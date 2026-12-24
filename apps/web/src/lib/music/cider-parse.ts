import type { NowListening } from "./music-types";

/** The server takes this many, see `ciderImport` in `music-connections.ts`. */
const MAX_RECENT = 50;

/** One field of an answer that hasn't been checked yet. */
export function field(value: unknown, key: string): unknown {
	return typeof value === "object" && value !== null
		? (value as Record<string, unknown>)[key]
		: undefined;
}

export const text = (value: unknown): string | null =>
	typeof value === "string" && value.trim() ? value.trim() : null;

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const COVER_SIZE = 1200;
/** Rows show songs small, and there can be thousands. */
const SONG_COVER_SIZE = 300;

/** Artwork links can still have Apple's size placeholders in them. */
export function ciderCover(artwork: unknown, size = COVER_SIZE): string | null {
	const url = text(field(artwork, "url"));
	if (!url?.startsWith("https://")) return null;
	return url
		.replace("{w}", String(size))
		.replace("{h}", String(size))
		.replace("{c}", "bb")
		.replace("{f}", "jpg");
}

export function parseCiderPlayback(body: unknown): NowListening | null {
	const data = field(body, "data");
	const track = field(data, "nowPlaying");
	const state = field(data, "state");
	const title = text(field(track, "name"));
	if (!title || state === "stopped") return null;
	const url = text(field(track, "url"));
	return {
		provider: "cider",
		title,
		artistName: text(field(track, "artistName")) ?? "",
		albumTitle: text(field(track, "albumName")),
		coverUrl: ciderCover(field(track, "artwork")),
		url: url?.startsWith("https://") ? url : null,
		albumId: null,
		isPlaying: state === "playing",
		isFavorite: field(track, "inFavorites") === true,
	};
}

/** The playing song with its place in seconds, for the player bar. */
export function parseCiderPlayer(body: unknown) {
	const now = parseCiderPlayback(body);
	if (!now) return null;
	const time = field(field(body, "data"), "time");
	const seconds = (key: string) => {
		const value = field(time, key);
		return typeof value === "number" && value > 0 ? value : 0;
	};
	return {
		...now,
		elapsed: seconds("currentTime"),
		duration: seconds("duration"),
	};
}

/** Every song in Cider's queue, the ones already played too. */
export function parseCiderQueue(body: unknown): {
	position: number;
	items: { id: string; title: string }[];
} {
	const data = field(body, "data");
	const position = field(data, "position");
	return {
		position: typeof position === "number" ? position : 0,
		items: list(field(data, "items")).map((item) => {
			const track = field(item, "track");
			return {
				id: text(field(track, "id")) ?? "",
				title: text(field(field(track, "attributes"), "name")) ?? "",
			};
		}),
	};
}

export function parseCiderAlbums(body: unknown) {
	return list(field(field(body, "data"), "items")).flatMap((item) => {
		const externalId = text(field(item, "id"));
		const title = text(field(item, "name"));
		if (!externalId || !title) return [];
		return [
			{
				externalId,
				title,
				artistName: text(field(item, "artistName")) ?? "",
				coverUrl: ciderCover(field(item, "artwork")),
			},
		];
	});
}

export function parseCiderSongs(body: unknown) {
	return list(field(field(body, "data"), "items")).flatMap((item) => {
		const externalId = text(field(item, "id"));
		const title = text(field(item, "name"));
		if (!externalId || !title) return [];
		return [
			{
				externalId,
				title,
				artistName: text(field(item, "artistName")) ?? "",
				albumTitle: text(field(item, "albumName")),
				coverUrl: ciderCover(field(item, "artwork"), SONG_COVER_SIZE),
			},
		];
	});
}

/** Apple's own answer, which Cider may wrap in one more `data`. */
export function appleRows(body: unknown): unknown[] {
	const outer = field(body, "data");
	return Array.isArray(outer) ? outer : list(field(outer, "data"));
}

/** Ids of the songs with a love rating, which is what Apple calls a favorite. */
export function parseLovedIds(body: unknown): string[] {
	return appleRows(body).flatMap((row) => {
		const id = text(field(row, "id"));
		return id && field(field(row, "attributes"), "value") === 1 ? [id] : [];
	});
}

export function parseCiderPlays(body: unknown) {
	return appleRows(body)
		.slice(0, MAX_RECENT)
		.flatMap((row) => {
			const track = field(row, "attributes");
			const title = text(field(track, "name"));
			if (!title) return [];
			return [
				{
					title,
					artistName: text(field(track, "artistName")) ?? "",
					albumTitle: text(field(track, "albumName")),
					coverUrl: ciderCover(field(track, "artwork")),
					url: text(field(track, "url")),
				},
			];
		});
}
