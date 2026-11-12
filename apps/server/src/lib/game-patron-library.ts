import type { ContentVisibility } from "@still/db";
import { makeId } from "./cuid";
import {
	type GameLogStatus as LibGameLogStatus,
	nextLibraryState,
} from "./game-library";
import { steamPublishOutcome } from "./game-review-sync";

/** Patron game log fields accepted on create/update. */
export type PatronGameLogInput = {
	userId: string;
	gameId: number;
	rating?: number | null;
	gameStatus: LibGameLogStatus;
	gameHours?: number | null;
	gamePlatform: string;
	watchedAt?: Date;
	visibility: ContentVisibility;
	/** Platform names from the cached `game` row — used to validate `gamePlatform`. */
	platforms: readonly string[];
};

export type MemoryGameLogRow = {
	id: string;
	userId: string;
	gameId: number;
	rating: number | null;
	gameStatus: LibGameLogStatus;
	gameHours: number | null;
	gamePlatform: string | null;
	watchedAt: Date;
	visibility: ContentVisibility;
};

export interface GamePatronLibraryStore {
	getLog(userId: string, gameId: number): MemoryGameLogRow | null;
	hasWishlist(userId: string, gameId: number): boolean;
	seedWishlist(userId: string, gameId: number): void;
	deleteWishlist(userId: string, gameId: number): void;
	insertLog(row: MemoryGameLogRow): void;
	updateLog(
		logId: string,
		patch: Omit<MemoryGameLogRow, "id" | "userId" | "gameId">,
	): void;
	insertWishlist(userId: string, gameId: number): void;
}

/** In-memory patron library for route-level tests (no database). */
export function createMemoryGamePatronLibraryStore(): GamePatronLibraryStore & {
	logs: MemoryGameLogRow[];
	wishlists: { userId: string; gameId: number }[];
} {
	const logs: MemoryGameLogRow[] = [];
	const wishlists: { userId: string; gameId: number }[] = [];

	return {
		logs,
		wishlists,
		getLog(userId, gameId) {
			return (
				logs.find((row) => row.userId === userId && row.gameId === gameId) ??
				null
			);
		},
		hasWishlist(userId, gameId) {
			return wishlists.some(
				(row) => row.userId === userId && row.gameId === gameId,
			);
		},
		seedWishlist(userId, gameId) {
			if (!this.hasWishlist(userId, gameId)) {
				wishlists.push({ userId, gameId });
			}
		},
		deleteWishlist(userId, gameId) {
			const idx = wishlists.findIndex(
				(row) => row.userId === userId && row.gameId === gameId,
			);
			if (idx >= 0) wishlists.splice(idx, 1);
		},
		insertLog(row) {
			logs.push(row);
		},
		updateLog(logId, patch) {
			const idx = logs.findIndex((row) => row.id === logId);
			if (idx < 0) return;
			logs[idx] = { ...logs[idx], ...patch };
		},
		insertWishlist(userId, gameId) {
			if (!this.hasWishlist(userId, gameId)) {
				wishlists.push({ userId, gameId });
			}
		},
	};
}

function assertGamePlatform(
	platform: string,
	allowed: readonly string[],
): void {
	if (!allowed.includes(platform)) {
		throw new Error("gamePlatform is not one of this game's platforms");
	}
}

/** Upsert one current game log and clear wishlist when `nextLibraryState` requires it. */
export function applyPatronGameLog(
	store: GamePatronLibraryStore,
	input: PatronGameLogInput,
): { logId: string; updated: boolean } {
	assertGamePlatform(input.gamePlatform, input.platforms);
	const watchedAt = input.watchedAt ?? new Date();
	const existing = store.getLog(input.userId, input.gameId);
	const state = {
		hasLog: existing != null,
		hasWishlist: store.hasWishlist(input.userId, input.gameId),
	};
	const next = nextLibraryState("log", state);
	if (next.hasWishlist === false && state.hasWishlist) {
		store.deleteWishlist(input.userId, input.gameId);
	}

	const payload = {
		rating: input.rating ?? null,
		gameStatus: input.gameStatus,
		gameHours: input.gameHours ?? null,
		gamePlatform: input.gamePlatform,
		watchedAt,
		visibility: input.visibility,
	};

	if (existing) {
		store.updateLog(existing.id, payload);
		return { logId: existing.id, updated: true };
	}

	const logId = makeId("log");
	store.insertLog({
		id: logId,
		userId: input.userId,
		gameId: input.gameId,
		...payload,
	});
	return { logId, updated: false };
}

/** Insert wishlist only when library rules allow it. */
export function applyPatronGameWishlist(
	store: GamePatronLibraryStore,
	input: { userId: string; gameId: number },
): { inserted: boolean } {
	const state = {
		hasLog: store.getLog(input.userId, input.gameId) != null,
		hasWishlist: store.hasWishlist(input.userId, input.gameId),
	};
	const next = nextLibraryState("wishlist", state);
	if (!next.hasWishlist) return { inserted: false };
	store.insertWishlist(input.userId, input.gameId);
	return { inserted: true };
}

type SteamPublishInput = {
	publishReviewOnLog: boolean;
	steamReachable: boolean;
	loadSteamReview: () => { recommendationId: string; body: string } | null;
	existingRecommendationIds: readonly string[];
	saveLog: () => void;
};

/** Wraps `steamPublishOutcome` and maps mapper failures to the patron-facing note. */
export async function resolveSteamPublishOnGameLog(
	input: SteamPublishInput,
): Promise<{
	insertReview: boolean;
	note: string | null;
	steamSync: boolean;
	recommendationId: string | null;
	body: string | null;
}> {
	input.saveLog();
	let recommendationId: string | null = null;
	let body: string | null = null;
	const steamReachable = input.steamReachable;

	if (input.publishReviewOnLog) {
		try {
			const mapped = input.loadSteamReview();
			recommendationId = mapped?.recommendationId ?? null;
			body = mapped?.body ?? null;
		} catch {
			return {
				insertReview: false,
				note: "Steam review was not brought over",
				steamSync: false,
				recommendationId: null,
				body: null,
			};
		}
	}

	const outcome = steamPublishOutcome({
		preferenceOn: input.publishReviewOnLog,
		steamReachable,
		steamRecommendationId: recommendationId,
		existingIds: input.existingRecommendationIds,
	});

	return {
		insertReview: outcome.insertReview,
		note: outcome.note,
		steamSync: outcome.steamSync,
		recommendationId: outcome.insertReview ? recommendationId : null,
		body: outcome.insertReview ? body : null,
	};
}

export function normalizeGameHours(raw: number | undefined): string | null {
	if (raw == null || !Number.isFinite(raw)) return null;
	return (Math.round(raw * 10) / 10).toFixed(1);
}
