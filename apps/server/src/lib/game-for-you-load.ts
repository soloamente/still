import { db, game, gameWishlist, log } from "@still/db";
import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";

import { BoundedTtlCache } from "./bounded-ttl-cache";
import { hasEroticTheme } from "./game-catalogue";
import type { IgdbPost } from "./game-detail-extras";
import {
	dailyPickIndex,
	dailyPicksFirst,
	type ForYouCandidate,
	type GameLogSignal,
	likedSeedIds,
	pickSeedGames,
	scoreForYouCandidates,
	seedWeight,
	steamAppIdFromExternalGames,
} from "./game-for-you";
import { loadPlayingArt } from "./game-playing-art";

/** Seeds per request — one IGDB call covers all of them. */
const MAX_SEEDS = 8;
const MAX_CANDIDATES = 60;
/** Hero + rail, like the /home taste hero. */
const MAX_PICKS = 16;
/** Covers in the "Similar to" stack on a pick. */
const MAX_BECAUSE_GAMES = 3;
/** A patron's pick is stable for the day; recompute at most every 6h per process. */
const FOR_YOU_TTL_MS = 6 * 60 * 60 * 1000;
const IGDB_IMAGE_ID = /^[a-z0-9]+$/i;

/** Mirrored in web `games-for-you-client.ts`. */
export type GameForYouPick = {
	igdbId: number;
	title: string;
	year: number | null;
	summary: string | null;
	genres: string[];
	coverUrl: string | null;
	backdropUrl: string | null;
	/** Steam app id — the hero plays Steam's gameplay clips; art is the fallback. */
	steamAppId: number | null;
	/** Title of the patron's game this pick is most similar to. */
	because: string;
	/** The patron's own games it is similar to, best liked first. */
	becauseOf: GameForYouReason[];
};

export type GameForYouReason = {
	igdbId: number;
	title: string;
	coverUrl: string | null;
};

export type GamePlayingEntry = {
	igdbId: number;
	title: string;
	coverUrl: string | null;
	/** Landscape art without a logo on it. */
	backdropUrl: string | null;
	logoUrl: string | null;
	hours: number | null;
	platform: string | null;
	/** Where the game can be played, for the log sheet. */
	platforms: string[];
	/** The log as the log sheet edits it. */
	log: {
		id: string;
		rating: number | null;
		gameStatus: "playing";
		gameHours: string | null;
		gamePlatform: string | null;
		watchedAt: string;
		visibility: typeof log.$inferSelect.visibility;
	};
	updatedAt: string;
};

type IgdbSeedRow = { id: number; similar_games?: number[]; genres?: number[] };
type IgdbCandidateRow = {
	id: number;
	name?: string;
	summary?: string;
	first_release_date?: number;
	total_rating_count?: number;
	genres?: { id: number; name?: string }[];
	themes?: { name?: string }[];
	cover?: { image_id?: string };
	artworks?: { image_id?: string }[];
	screenshots?: { image_id?: string }[];
	external_games?: { external_game_source?: number; uid?: string }[];
};

function igdbImage(size: string, imageId: string | undefined): string | null {
	return imageId && IGDB_IMAGE_ID.test(imageId)
		? `https://images.igdb.com/igdb/image/upload/${size}/${imageId}.jpg`
		: null;
}

async function loadPatronGameSignals(userId: string) {
	const [logs, wishlist] = await Promise.all([
		db
			.select({
				igdbId: log.gameId,
				title: game.title,
				coverUrl: game.coverUrl,
				rating: log.rating,
				status: log.gameStatus,
			})
			.from(log)
			.innerJoin(game, eq(log.gameId, game.igdbId))
			.where(
				and(
					eq(log.userId, userId),
					isNull(log.removedAt),
					isNotNull(log.gameId),
				),
			),
		db
			.select({ igdbId: gameWishlist.gameId })
			.from(gameWishlist)
			.where(eq(gameWishlist.userId, userId)),
	]);
	const signals: GameLogSignal[] = logs.flatMap((row) =>
		row.igdbId == null
			? []
			: [
					{
						igdbId: row.igdbId,
						title: row.title,
						rating: row.rating,
						status: row.status,
					},
				],
	);
	const ownedIds = new Set<number>([
		...signals.map((signal) => signal.igdbId),
		...wishlist.map((row) => row.igdbId),
	]);
	const reasonById = new Map(
		logs.flatMap((row): [number, GameForYouReason][] =>
			row.igdbId == null
				? []
				: [
						[
							row.igdbId,
							{
								igdbId: row.igdbId,
								title: row.title,
								coverUrl: row.coverUrl,
							},
						],
					],
		),
	);
	return { signals, ownedIds, reasonById };
}

function toPick(
	row: IgdbCandidateRow,
	because: string,
	becauseOf: GameForYouReason[],
): GameForYouPick {
	const art = row.artworks?.[0]?.image_id ?? row.screenshots?.[0]?.image_id;
	return {
		igdbId: row.id,
		title: row.name?.trim() || "Untitled",
		year: row.first_release_date
			? new Date(row.first_release_date * 1000).getUTCFullYear()
			: null,
		summary: row.summary?.trim() || null,
		genres: (row.genres ?? [])
			.flatMap((genre) => (genre.name ? [genre.name] : []))
			.slice(0, 3),
		coverUrl: igdbImage("t_cover_big_2x", row.cover?.image_id),
		backdropUrl: igdbImage("t_1080p", art),
		steamAppId: steamAppIdFromExternalGames(row.external_games),
		because,
		becauseOf,
	};
}

/** Ranked picks (best first) for one patron — empty when they have no positive game logs. */
export async function loadGamesForYou(
	userId: string,
	igdb: IgdbPost,
): Promise<GameForYouPick[]> {
	const { signals, ownedIds, reasonById } = await loadPatronGameSignals(userId);
	const seedLogs = pickSeedGames(signals, MAX_SEEDS);
	if (!seedLogs.length) return [];

	const seedRows = (await igdb(
		"games",
		`fields similar_games,genres; where id = (${seedLogs.map((seed) => seed.igdbId).join(",")}); limit ${MAX_SEEDS};`,
	)) as IgdbSeedRow[] | null;
	// Throw so an IGDB outage is not cached as "nothing to suggest".
	if (!seedRows) throw new Error("IGDB seeds unavailable");

	const similarBySeed = new Map(
		seedRows.map((row) => [row.id, row.similar_games ?? []]),
	);
	const candidateIds = [
		...new Set(seedRows.flatMap((row) => row.similar_games ?? [])),
	]
		.filter((id) => !ownedIds.has(id))
		.slice(0, MAX_CANDIDATES);
	if (!candidateIds.length) return [];

	const allCandidateRows = (await igdb(
		"games",
		`fields name,summary,first_release_date,total_rating_count,genres.name,themes.name,cover.image_id,artworks.image_id,screenshots.image_id,external_games.external_game_source,external_games.uid; where id = (${candidateIds.join(",")}); limit ${MAX_CANDIDATES};`,
	)) as IgdbCandidateRow[] | null;
	if (!allCandidateRows) throw new Error("IGDB candidates unavailable");
	const candidateRows = allCandidateRows.filter(
		(row) =>
			!hasEroticTheme((row.themes ?? []).map((theme) => theme.name ?? "")),
	);

	const rowById = new Map(candidateRows.map((row) => [row.id, row]));
	const candidates: ForYouCandidate[] = candidateRows.map((row) => ({
		igdbId: row.id,
		title: row.name ?? "",
		genreIds: (row.genres ?? []).map((genre) => genre.id),
		popularity: row.total_rating_count ?? 0,
	}));
	const seedGenres = new Map(seedRows.map((row) => [row.id, row.genres ?? []]));
	const ranked = scoreForYouCandidates({
		seeds: seedLogs.map((seed) => ({
			igdbId: seed.igdbId,
			title: seed.title,
			weight: seedWeight(seed),
			genreIds: seedGenres.get(seed.igdbId) ?? [],
		})),
		similarBySeed,
		candidates,
		ownedIds,
	});
	return ranked.slice(0, MAX_PICKS).flatMap((entry) => {
		const row = rowById.get(entry.igdbId);
		// A hero needs art to stand on.
		if (!row || !(row.artworks?.length || row.screenshots?.length)) return [];
		const becauseOf = likedSeedIds(entry.becauseIds, seedLogs)
			.flatMap((id) => reasonById.get(id) ?? [])
			.slice(0, MAX_BECAUSE_GAMES);
		return [toPick(row, entry.because, becauseOf)];
	});
}

const forYouMemory = new BoundedTtlCache<GameForYouPick[]>(
	FOR_YOU_TTL_MS,
	2000,
);

/** Picks for the /games hero, today's pick first; empty when there is nothing to suggest. */
export async function fetchGamesForYouToday(
	userId: string,
	igdb: IgdbPost,
	now = new Date(),
): Promise<GameForYouPick[]> {
	const dayKey = now.toISOString().slice(0, 10);
	const key = `${userId}:${dayKey}`;
	let picks = forYouMemory.get(key);
	if (!picks) {
		try {
			picks = await loadGamesForYou(userId, igdb);
			forYouMemory.set(key, picks);
		} catch (error) {
			console.error("[games] for-you", error);
			return [];
		}
	}
	return dailyPicksFirst(picks, dailyPickIndex(userId, dayKey, picks.length));
}

/** The patron's games marked Playing, most recently updated first. */
export async function fetchGamesPlaying(
	userId: string,
	igdb: IgdbPost,
): Promise<GamePlayingEntry[]> {
	const rows = await db
		.select({
			igdbId: game.igdbId,
			title: game.title,
			coverUrl: game.coverUrl,
			platforms: game.platforms,
			// Found by the game page: IGDB's wordmark, else Steam's.
			storedLogoUrl: sql<
				string | null
			>`coalesce(${game.detailPayload} ->> 'igdbTitleLogoUrl', ${game.detailPayload} ->> 'titleLogoUrl')`,
			logId: log.id,
			rating: log.rating,
			hours: log.gameHours,
			platform: log.gamePlatform,
			watchedAt: log.watchedAt,
			visibility: log.visibility,
			updatedAt: log.updatedAt,
		})
		.from(log)
		.innerJoin(game, eq(log.gameId, game.igdbId))
		.where(
			and(
				eq(log.userId, userId),
				isNull(log.removedAt),
				eq(log.gameStatus, "playing"),
			),
		)
		.orderBy(desc(log.updatedAt))
		.limit(24);
	const artById = await loadPlayingArt(
		rows.map((row) => row.igdbId),
		igdb,
	);
	return rows.map((row) => ({
		igdbId: row.igdbId,
		title: row.title,
		coverUrl: row.coverUrl,
		hours: row.hours != null ? Number(row.hours) : null,
		platform: row.platform,
		platforms: row.platforms,
		backdropUrl: artById.get(row.igdbId)?.backdropUrl ?? null,
		logoUrl: artById.get(row.igdbId)?.logoUrl ?? row.storedLogoUrl,
		log: {
			id: row.logId,
			rating: row.rating,
			gameStatus: "playing" as const,
			gameHours: row.hours,
			gamePlatform: row.platform,
			watchedAt: row.watchedAt.toISOString(),
			visibility: row.visibility,
		},
		updatedAt: row.updatedAt.toISOString(),
	}));
}
