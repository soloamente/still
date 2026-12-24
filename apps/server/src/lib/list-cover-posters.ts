import { db, game, listItem, movie, tv } from "@still/db";
import { desc, inArray } from "drizzle-orm";

import { listDisplayCoverMovieIds } from "./list-display-cover";

/** Posters on a list card rail. */
export const LIST_COVER_SLOT_COUNT = 4;

type ListRowWithId = {
	id: string;
	coverMovieIds: number[];
	coverTvIds?: number[];
	coverMovieId?: number | null;
	coverImageUrl?: string | null;
	/** Owner-picked `list_item` ids — lead the rail, recent items fill the rest. */
	coverItemIds?: string[] | null;
};

type CoverSlot = {
	movieId: number | null;
	tvId: number | null;
	gameId: number | null;
};

/**
 * Card rail slots per list (up to {@link LIST_COVER_SLOT_COUNT}): the owner's picks in
 * their order, then the most recently added items not already picked.
 */
async function coverSlotsByListId(
	rows: ListRowWithId[],
): Promise<Map<string, CoverSlot[]>> {
	if (rows.length === 0) return new Map();

	const items = await db
		.select({
			id: listItem.id,
			listId: listItem.listId,
			movieId: listItem.movieId,
			tvId: listItem.tvId,
			gameId: listItem.gameId,
		})
		.from(listItem)
		.where(
			inArray(
				listItem.listId,
				rows.map((r) => r.id),
			),
		)
		.orderBy(desc(listItem.addedAt));

	const itemsByList = new Map<string, typeof items>();
	for (const item of items) {
		const bucket = itemsByList.get(item.listId) ?? [];
		bucket.push(item);
		itemsByList.set(item.listId, bucket);
	}

	const byList = new Map<string, CoverSlot[]>();
	for (const row of rows) {
		const listItems = itemsByList.get(row.id) ?? [];
		const byId = new Map(listItems.map((item) => [item.id, item]));
		const picked = (row.coverItemIds ?? [])
			.map((id) => byId.get(id))
			.filter((item): item is NonNullable<typeof item> => Boolean(item));
		const pickedIds = new Set(picked.map((item) => item.id));
		const ordered = [
			...picked,
			...listItems.filter((item) => !pickedIds.has(item.id)),
		].slice(0, LIST_COVER_SLOT_COUNT);
		byList.set(
			row.id,
			ordered.map(({ movieId, tvId, gameId }) => ({ movieId, tvId, gameId })),
		);
	}
	return byList;
}

/**
 * Hydrates `coverPosterPaths` in **item order** (films + shows) for list lobby cards.
 * Pinned `coverMovieId` still applies via `listDisplayCoverMovieIds` when no custom image.
 */
export async function withCoverPosterPaths<L extends ListRowWithId>(
	rows: L[],
): Promise<(L & { coverPosterPaths: (string | null)[] })[]> {
	if (rows.length === 0) return [];

	const slotsByList = await coverSlotsByListId(rows);

	const movieIds = new Set<number>();
	const tvIds = new Set<number>();
	const gameIds = new Set<number>();
	for (const slots of slotsByList.values()) {
		for (const slot of slots) {
			if (slot.movieId != null) movieIds.add(slot.movieId);
			if (slot.tvId != null) tvIds.add(slot.tvId);
			if (slot.gameId != null) gameIds.add(slot.gameId);
		}
	}
	for (const r of rows) {
		for (const id of listDisplayCoverMovieIds(r)) movieIds.add(id);
		if (r.coverTvIds) {
			for (const id of r.coverTvIds) tvIds.add(id);
		}
	}

	const moviePosterById = new Map<number, string | null>();
	if (movieIds.size > 0) {
		const hits = await db
			.select({ tmdbId: movie.tmdbId, posterPath: movie.posterPath })
			.from(movie)
			.where(inArray(movie.tmdbId, [...movieIds]));
		for (const h of hits) moviePosterById.set(h.tmdbId, h.posterPath);
	}

	const tvPosterById = new Map<number, string | null>();
	if (tvIds.size > 0) {
		const hits = await db
			.select({ tmdbId: tv.tmdbId, posterPath: tv.posterPath })
			.from(tv)
			.where(inArray(tv.tmdbId, [...tvIds]));
		for (const h of hits) tvPosterById.set(h.tmdbId, h.posterPath);
	}

	/** IGDB covers are absolute URLs (`images.igdb.com`). */
	const gameCoverById = new Map<number, string | null>();
	if (gameIds.size > 0) {
		const hits = await db
			.select({ igdbId: game.igdbId, coverUrl: game.coverUrl })
			.from(game)
			.where(inArray(game.igdbId, [...gameIds]));
		for (const h of hits) gameCoverById.set(h.igdbId, h.coverUrl);
	}

	return rows.map((r) => {
		const customCover = r.coverImageUrl?.trim();
		if (customCover) {
			return { ...r, coverPosterPaths: [customCover] };
		}

		const pinned = r.coverMovieId;
		// Picked rail posters win over the legacy single-title pin.
		if (pinned != null && !(r.coverItemIds?.length ?? 0)) {
			const displayIds = listDisplayCoverMovieIds(r);
			return {
				...r,
				coverPosterPaths: displayIds.map(
					(id) => moviePosterById.get(id) ?? null,
				),
			};
		}

		const slots = slotsByList.get(r.id) ?? [];
		const orderedPaths = slots.map((slot) => {
			if (slot.movieId != null) {
				return moviePosterById.get(slot.movieId) ?? null;
			}
			if (slot.tvId != null) {
				return tvPosterById.get(slot.tvId) ?? null;
			}
			if (slot.gameId != null) {
				return gameCoverById.get(slot.gameId) ?? null;
			}
			return null;
		});

		if (orderedPaths.length > 0) {
			return { ...r, coverPosterPaths: orderedPaths };
		}

		// Fallback: legacy movie-only ids when no items returned (empty list).
		const displayIds = listDisplayCoverMovieIds(r);
		return {
			...r,
			coverPosterPaths: displayIds.map((id) => moviePosterById.get(id) ?? null),
		};
	});
}
