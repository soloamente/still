import type { ListBoardRow } from "@/lib/list-board-row";
import {
	listPosterDisplayUrl,
	listWordmarkImageProxyUrl,
	resolveListCoverImageSrc,
} from "@/lib/list-cover-image";

/**
 * URL + sort helpers for `/lists` — mirrors `watchlist-lobby-order` so the page reuses
 * `HomeStickyChrome` and the home poster grid stack.
 */
export type ListsLobbyOrder = "recently_updated" | "oldest" | "title_az";

const DEFAULT_ORDER: ListsLobbyOrder = "recently_updated";

export function parseListsLobbyOrder(
	raw: string | null | undefined,
): ListsLobbyOrder {
	if (raw === "recently_updated" || raw === "oldest" || raw === "title_az") {
		return raw;
	}
	return DEFAULT_ORDER;
}

export function buildListsLobbyHref(opts: { order: ListsLobbyOrder }): string {
	if (opts.order === DEFAULT_ORDER) return "/lists";
	const params = new URLSearchParams();
	params.set("order", opts.order);
	return `/lists?${params.toString()}`;
}

export function sortListsLobbyRows(
	rows: ListBoardRow[],
	order: ListsLobbyOrder,
): ListBoardRow[] {
	const sorted = [...rows];
	switch (order) {
		case "recently_updated":
			sorted.sort(
				(a, b) =>
					new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
			);
			break;
		case "oldest":
			sorted.sort(
				(a, b) =>
					new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime(),
			);
			break;
		case "title_az":
			sorted.sort((a, b) =>
				a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
			);
			break;
		default: {
			const _exhaustive: never = order;
			void _exhaustive;
		}
	}
	return sorted;
}

/** Lobby grid seed — first cover still drives the poster cell (same shape as `PopularMovieSeed`). */
export type ListLobbySeed = {
	id: string;
	title: string;
	description: string | null;
	poster_url: string | null;
	isPublic: boolean;
	itemsCount: number;
	likesCount: number;
	/** Last edit — community period chips filter on this (lists lobby sort uses it too). */
	updatedAt: string;
	/** `favorites` lists are system-managed — hide destructive context actions. */
	systemKind?: string | null;
	/** Invited editor — show **Shared** chip and trim owner-only lobby actions. */
	listRole?: "owner" | "collaborator";
	ownerHandle?: string;
	/** Curator name for Community shelf cards. */
	ownerDisplayName?: string;
	ownerImage?: string | null;
	/** Up to four recent cover posters for the shelf card rail (custom cover first). */
	rail_poster_urls?: string[];
	/** Premium title art (proxied) — shown instead of the text title on shelf cards. */
	wordmark_url?: string | null;
};

function listRailPosterUrls(
	row: ListBoardRow,
	customCover: string | null,
): string[] {
	// Private Vercel Blob slots must go through the cover proxy, never raw.
	const urls = (row.coverPosterPaths ?? [])
		.map((path) => listPosterDisplayUrl(row.id, path, row.updatedAt, "w342"))
		.filter((url): url is string => Boolean(url));
	const withCover = customCover ? [customCover, ...urls] : urls;
	return [...new Set(withCover)];
}

export function listBoardRowToLobbySeed(row: ListBoardRow): ListLobbySeed {
	const customCover = resolveListCoverImageSrc(
		row.id,
		row.coverImageUrl,
		row.updatedAt,
	);
	const rail_poster_urls = listRailPosterUrls(row, customCover);
	const wordmark_url = row.wordmarkImageUrl
		? listWordmarkImageProxyUrl(row.id, row.updatedAt)
		: null;
	if (customCover) {
		return {
			rail_poster_urls,
			wordmark_url,
			id: row.id,
			title: row.title,
			description: row.description,
			poster_url: customCover,
			isPublic: row.isPublic,
			itemsCount: row.itemsCount,
			likesCount: row.likesCount,
			updatedAt: row.updatedAt,
			systemKind: row.systemKind ?? null,
			listRole: row.listRole,
			ownerHandle: row.ownerHandle,
			ownerDisplayName: row.ownerDisplayName,
			ownerImage: row.ownerImage,
		};
	}
	const poster_url = rail_poster_urls[0] ?? null;
	return {
		rail_poster_urls,
		wordmark_url,
		id: row.id,
		title: row.title,
		description: row.description,
		poster_url,
		isPublic: row.isPublic,
		itemsCount: row.itemsCount,
		likesCount: row.likesCount,
		updatedAt: row.updatedAt,
		systemKind: row.systemKind ?? null,
		listRole: row.listRole,
		ownerHandle: row.ownerHandle,
		ownerDisplayName: row.ownerDisplayName,
		ownerImage: row.ownerImage,
	};
}
