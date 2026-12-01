import {
	type ContentVisibility,
	db,
	game,
	log,
	patronSteamLibrary,
} from "@still/db";
import { and, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { upsertPatronGameLogDb } from "./game-patron-library-db";
import {
	STEAM_DIARY_MIN_MINUTES,
	type SteamDiaryDecision,
	type SteamDiaryStatus,
	shouldAskAboutSteamGame,
	steamPlaytimeHours,
	suggestSteamDiaryStatus,
} from "./game-steam-diary";

/** Played library games looked up on IGDB per sync. */
export const STEAM_DIARY_MAX_NEW_LOOKUPS = 100;
/** Games shown in one review. */
export const STEAM_DIARY_MAX_CANDIDATES = 100;

export type SteamDiaryCandidate = {
	igdbId: number;
	steamAppId: number;
	title: string;
	year: number | null;
	coverUrl: string | null;
	hours: number;
	lastPlayedAt: string | null;
	suggestedStatus: SteamDiaryStatus;
	/** Platform the log is saved on (`pc` when the game is on PC). */
	platform: string | null;
	/** The time to beat is already stored on the game row. */
	hasTimeToBeat: boolean;
};

const askableDecision = or(
	isNull(patronSteamLibrary.diaryDecision),
	eq(patronSteamLibrary.diaryDecision, "skipped"),
);

/**
 * Played Steam games with no catalogue row yet, newest played first, so the
 * sync can match them on IGDB before they can be suggested.
 */
export async function steamLibraryAppIdsToResolve(
	userId: string,
	limit = STEAM_DIARY_MAX_NEW_LOOKUPS,
): Promise<number[]> {
	const rows = await db
		.select({ steamAppId: patronSteamLibrary.steamAppId })
		.from(patronSteamLibrary)
		.leftJoin(game, eq(game.steamAppId, patronSteamLibrary.steamAppId))
		.where(
			and(
				eq(patronSteamLibrary.userId, userId),
				gte(patronSteamLibrary.playtimeMinutes, STEAM_DIARY_MIN_MINUTES),
				isNull(game.igdbId),
				askableDecision,
			),
		)
		.orderBy(sql`${patronSteamLibrary.lastPlayedAt} desc nulls last`)
		.limit(limit);
	return rows.map((row) => row.steamAppId);
}

type CandidateRow = {
	steamAppId: number;
	playtimeMinutes: number;
	lastPlayedAt: Date | null;
	diaryDecision: string | null;
	diaryDecidedStatus: string | null;
	igdbId: number;
	title: string;
	year: number | null;
	coverUrl: string | null;
	platforms: string[] | null;
	mainStory: number | null;
	hasTimeToBeat: boolean;
};

async function loadCandidateRows(userId: string): Promise<CandidateRow[]> {
	return db
		.select({
			steamAppId: patronSteamLibrary.steamAppId,
			playtimeMinutes: patronSteamLibrary.playtimeMinutes,
			lastPlayedAt: patronSteamLibrary.lastPlayedAt,
			diaryDecision: patronSteamLibrary.diaryDecision,
			diaryDecidedStatus: patronSteamLibrary.diaryDecidedStatus,
			igdbId: game.igdbId,
			title: game.title,
			year: game.year,
			coverUrl: game.coverUrl,
			platforms: game.platforms,
			// Only the one number — never the whole detail payload.
			mainStory: sql<
				number | null
			>`(${game.detailPayload} -> 'timeToBeat' ->> 'mainStory')::float8`,
			hasTimeToBeat: sql<boolean>`coalesce(${game.detailPayload} ? 'timeToBeat', false)`,
		})
		.from(patronSteamLibrary)
		.innerJoin(game, eq(game.steamAppId, patronSteamLibrary.steamAppId))
		.leftJoin(
			log,
			and(
				eq(log.userId, patronSteamLibrary.userId),
				eq(log.gameId, game.igdbId),
				isNull(log.removedAt),
			),
		)
		.where(
			and(
				eq(patronSteamLibrary.userId, userId),
				gte(patronSteamLibrary.playtimeMinutes, STEAM_DIARY_MIN_MINUTES),
				isNull(log.id),
				askableDecision,
			),
		)
		.orderBy(desc(patronSteamLibrary.lastPlayedAt));
}

/** Played Steam games not in the diary that the patron hasn't answered about. */
export async function loadSteamDiaryCandidates(
	userId: string,
	now: Date = new Date(),
): Promise<SteamDiaryCandidate[]> {
	const rows = await loadCandidateRows(userId);
	const seenGames = new Set<number>();
	const candidates: SteamDiaryCandidate[] = [];
	for (const row of rows) {
		if (seenGames.has(row.igdbId)) continue;
		const suggestion = suggestSteamDiaryStatus({
			playtimeMinutes: row.playtimeMinutes,
			lastPlayedAt: row.lastPlayedAt,
			mainStoryHours: row.mainStory,
			now,
		});
		if (
			!suggestion ||
			!shouldAskAboutSteamGame({
				suggestion,
				decision: row.diaryDecision,
				decidedStatus: row.diaryDecidedStatus,
			})
		) {
			continue;
		}
		seenGames.add(row.igdbId);
		const platforms = row.platforms ?? [];
		candidates.push({
			igdbId: row.igdbId,
			steamAppId: row.steamAppId,
			title: row.title,
			year: row.year,
			coverUrl: row.coverUrl,
			hours: steamPlaytimeHours(row.playtimeMinutes),
			lastPlayedAt: row.lastPlayedAt?.toISOString() ?? null,
			suggestedStatus: suggestion,
			platform: platforms.includes("pc") ? "pc" : (platforms[0] ?? null),
			hasTimeToBeat: Boolean(row.hasTimeToBeat),
		});
		if (candidates.length >= STEAM_DIARY_MAX_CANDIDATES) break;
	}
	return candidates;
}

/** Store IGDB time to beat on cached games (`{}` = looked up, IGDB has none). */
export async function storeGameTimeToBeat(
	entries: readonly { igdbId: number; timeToBeat: Record<string, number> }[],
): Promise<void> {
	for (const entry of entries) {
		await db
			.update(game)
			.set({
				detailPayload: sql`coalesce(${game.detailPayload}, '{}'::jsonb) || jsonb_build_object('timeToBeat', ${JSON.stringify(entry.timeToBeat)}::jsonb)`,
			})
			.where(eq(game.igdbId, entry.igdbId));
	}
}

async function markSteamDiaryDecision(input: {
	userId: string;
	steamAppIds: readonly number[];
	decision: SteamDiaryDecision;
	decidedStatus: (steamAppId: number) => SteamDiaryStatus | null;
	now: Date;
}): Promise<void> {
	// Group by suggested status so each group is one UPDATE.
	const byStatus = new Map<string | null, number[]>();
	for (const appId of input.steamAppIds) {
		const status = input.decidedStatus(appId);
		byStatus.set(status, [...(byStatus.get(status) ?? []), appId]);
	}
	for (const [status, appIds] of byStatus) {
		await db
			.update(patronSteamLibrary)
			.set({
				diaryDecision: input.decision,
				diaryDecidedStatus: status,
				diaryDecidedAt: input.now,
			})
			.where(
				and(
					eq(patronSteamLibrary.userId, input.userId),
					inArray(patronSteamLibrary.steamAppId, appIds),
				),
			);
	}
}

/**
 * Write the diary logs the patron kept and remember every answer. Only games
 * that are still candidates are touched, so a stale client cannot overwrite a
 * log made since; hours and dates come from the stored Steam library.
 */
export async function importSteamDiaryEntries(input: {
	userId: string;
	items: readonly { igdbId: number; status: SteamDiaryStatus }[];
	skipIgdbIds: readonly number[];
	visibility: ContentVisibility;
	now?: Date;
}): Promise<{ imported: number; skipped: number; failed: number }> {
	const now = input.now ?? new Date();
	const candidates = await loadSteamDiaryCandidates(input.userId, now);
	const byGame = new Map(candidates.map((row) => [row.igdbId, row]));
	const importedApps: number[] = [];
	let failed = 0;

	for (const item of input.items) {
		const candidate = byGame.get(item.igdbId);
		if (!candidate) continue;
		try {
			await upsertPatronGameLogDb({
				userId: input.userId,
				gameId: candidate.igdbId,
				gameStatus: item.status,
				gameHours: candidate.hours,
				...(candidate.platform ? { gamePlatform: candidate.platform } : {}),
				watchedAt: candidate.lastPlayedAt
					? new Date(candidate.lastPlayedAt)
					: now,
				visibility: input.visibility,
			});
			importedApps.push(candidate.steamAppId);
		} catch (error) {
			failed += 1;
			console.error(
				`[steam-diary] could not log game ${candidate.igdbId}`,
				error,
			);
		}
	}

	const skippedApps = input.skipIgdbIds
		.map((igdbId) => byGame.get(igdbId)?.steamAppId)
		.filter((appId): appId is number => appId != null);
	const suggestionByApp = new Map(
		candidates.map((row) => [row.steamAppId, row.suggestedStatus]),
	);
	const decided = (appId: number) => suggestionByApp.get(appId) ?? null;

	if (importedApps.length > 0) {
		await markSteamDiaryDecision({
			userId: input.userId,
			steamAppIds: importedApps,
			decision: "imported",
			decidedStatus: decided,
			now,
		});
	}
	if (skippedApps.length > 0) {
		await markSteamDiaryDecision({
			userId: input.userId,
			steamAppIds: skippedApps,
			decision: "skipped",
			decidedStatus: decided,
			now,
		});
	}
	return {
		imported: importedApps.length,
		skipped: skippedApps.length,
		failed,
	};
}
