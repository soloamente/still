import type { MusicArtistCredit } from "@still/db";
import { BoundedTtlCache } from "../bounded-ttl-cache";
import { cacheRedis } from "../redis-cache";
import { releaseYear } from "./music-map";
import { type ItunesRow, itunes } from "./music-previews";

/**
 * Releases that only Apple Music has. They are kept under Apple's own number,
 * `apple-123`, so they get a page, a log and a place in Listen later like any
 * other album.
 */
const APPLE_ID = /^apple-(\d{1,15})$/;

const appleId = (id: number): string => `apple-${id}`;

export const isAppleId = (value: string): boolean => APPLE_ID.test(value);

const sized = (url: string | undefined, size: string): string | null =>
	url?.replace(/\/\d+x\d+bb(\.\w+)$/, `/${size}bb$1`) ?? null;

export type AppleRelease = {
	id: string;
	title: string;
	artistName: string;
	coverUrl: string | null;
	releaseDate: string | null;
	type: "Album" | "EP" | "Single";
	url: string;
};

/** Apple puts the kind in the title: "AOS - Single". */
export function readAppleRelease(row: ItunesRow): AppleRelease | null {
	if (row.wrapperType !== "collection" || !row.collectionId) return null;
	if (!row.collectionName || !row.collectionViewUrl) return null;
	const kind = row.collectionName.match(/ - (Single|EP)$/)?.[1];
	return {
		id: appleId(row.collectionId),
		title: row.collectionName.replace(/ - (Single|EP)$/, ""),
		artistName: row.artistName ?? "Unknown artist",
		coverUrl: sized(row.artworkUrl100, "600x600"),
		releaseDate: row.releaseDate?.slice(0, 10) ?? null,
		type: kind === "Single" || kind === "EP" ? kind : "Album",
		url: row.collectionViewUrl,
	};
}

export type AppleTrack = {
	songId: string;
	title: string;
	artistName: string;
	disc: number;
	position: number;
	lengthMs: number | null;
};

export function readAppleTracks(rows: readonly ItunesRow[]): AppleTrack[] {
	return rows.flatMap((row) =>
		row.kind === "song" && row.trackId && row.trackName
			? [
					{
						songId: appleId(row.trackId),
						title: row.trackName,
						artistName: row.artistName ?? "Unknown artist",
						disc: row.discNumber ?? 1,
						position: row.trackNumber ?? 1,
						lengthMs: row.trackTimeMillis ?? null,
					},
				]
			: [],
	);
}

/** Opening an album asks for it three times in a row: itself, its songs, its clips. */
const rowsOf = new BoundedTtlCache<ItunesRow[]>(10 * 60_000, 200);

export async function appleRowsOf(id: string): Promise<ItunesRow[]> {
	const number = id.match(APPLE_ID)?.[1];
	if (!number) return [];
	const known = rowsOf.get(number);
	if (known) return known;
	const rows = await itunes("lookup", {
		id: number,
		entity: "song",
		limit: "200",
	});
	rowsOf.set(number, rows);
	return rows;
}

const ARTIST_TTL_SEC = 180 * 24 * 60 * 60;
const artists = new BoundedTtlCache<string>(24 * 60 * 60_000, 2000);
const artistKey = (id: number) => `sense:music:apple-artist:${id}`;

/** Which artist here an Apple artist is, so a release links back to them. */
export async function rememberAppleArtist(
	id: number,
	artistId: string,
): Promise<void> {
	artists.set(String(id), artistId);
	const redis = await cacheRedis();
	await redis
		?.set(artistKey(id), artistId, { ex: ARTIST_TTL_SEC })
		.catch((error: unknown) =>
			console.warn("[music] Apple artist not remembered", error),
		);
}

async function artistOf(id: number | undefined): Promise<string | null> {
	if (!id) return null;
	const known = artists.get(String(id));
	if (known) return known;
	const redis = await cacheRedis();
	return (await redis?.get<string>(artistKey(id)).catch(() => null)) ?? null;
}

/** The album as it is stored. Null when Apple doesn't have it (any more). */
export async function readAppleAlbum(id: string) {
	const row = (await appleRowsOf(id)).find(
		({ wrapperType }) => wrapperType === "collection",
	);
	const release = row && readAppleRelease(row);
	if (!release || release.id !== id) return null;
	const artistMbid = await artistOf(row.artistId);
	const artists: MusicArtistCredit[] = artistMbid
		? [{ mbid: artistMbid, name: release.artistName, join: "" }]
		: [];
	return {
		mbid: id,
		title: release.title,
		artistName: release.artistName,
		artistMbid,
		artists,
		releaseDate: release.releaseDate,
		year: releaseYear(release.releaseDate),
		primaryType: release.type,
		coverUrl: release.coverUrl,
		links: [release.url],
	};
}
