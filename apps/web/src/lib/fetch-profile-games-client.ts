import type {
	ProfileGamesOrder,
	ProfileGamesStatus,
} from "@/lib/profile-category";
import { stillApiOrigin } from "@/lib/still-api-origin";

export type ProfileGameLogRow = {
	log: {
		id: string;
		/** Stored tenths (0–100). */
		rating: number | null;
		gameStatus: "playing" | "finished" | "dropped" | null;
		gameHours: string | null;
		gamePlatform: string | null;
	};
	game: { igdbId: number; title: string; coverUrl: string | null };
};

function normalizeGameLogRow(raw: unknown): ProfileGameLogRow | null {
	if (!raw || typeof raw !== "object") return null;
	const { log, game } = raw as {
		log?: Record<string, unknown>;
		game?: Record<string, unknown>;
	};
	if (!log || typeof log.id !== "string") return null;
	if (
		!game ||
		typeof game.igdbId !== "number" ||
		typeof game.title !== "string"
	)
		return null;
	const status = log.gameStatus;
	return {
		log: {
			id: log.id,
			rating: typeof log.rating === "number" ? log.rating : null,
			gameStatus:
				status === "playing" || status === "finished" || status === "dropped"
					? status
					: null,
			gameHours:
				typeof log.gameHours === "string" || typeof log.gameHours === "number"
					? String(log.gameHours)
					: null,
			gamePlatform:
				typeof log.gamePlatform === "string" ? log.gamePlatform : null,
		},
		game: {
			igdbId: game.igdbId,
			title: game.title,
			coverUrl: typeof game.coverUrl === "string" ? game.coverUrl : null,
		},
	};
}

/** Client page fetch for the profile **Games** grid (`GET /api/profiles/:handle/games`). */
export async function fetchProfileGameLogs(
	handle: string,
	opts: {
		order: ProfileGamesOrder;
		status: ProfileGamesStatus;
		page: number;
		/** Page size (API default 36, max 72). */
		limit?: number;
		signal?: AbortSignal;
	},
): Promise<
	{ results: ProfileGameLogRow[]; total_pages: number } | { error: true }
> {
	const url = new URL(
		`/api/profiles/${encodeURIComponent(handle)}/games`,
		stillApiOrigin(),
	);
	url.searchParams.set("page", String(opts.page));
	if (opts.limit != null) url.searchParams.set("limit", String(opts.limit));
	if (opts.order !== "latest") url.searchParams.set("order", opts.order);
	if (opts.status !== "all") url.searchParams.set("status", opts.status);

	try {
		const response = await fetch(url, {
			credentials: "include",
			cache: "no-store",
			signal: opts.signal,
		});
		if (!response.ok) return { error: true };
		const raw = (await response.json().catch(() => null)) as {
			results?: unknown[];
			total_pages?: number;
		} | null;
		if (!raw || !Array.isArray(raw.results)) return { error: true };
		return {
			results: raw.results
				.map(normalizeGameLogRow)
				.filter((row): row is ProfileGameLogRow => row != null),
			total_pages: typeof raw.total_pages === "number" ? raw.total_pages : 0,
		};
	} catch {
		// Network failure or an unmount abort — the pager shows retry or drops it.
		return { error: true };
	}
}
