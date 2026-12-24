import { BoundedTtlCache } from "../bounded-ttl-cache";
import { hit } from "../rate-limit";
import { readAppleRelease, readAppleTracks } from "./music-apple-releases";
import { isExplicitRow } from "./music-explicit";
import type { AlbumCard, SongCard } from "./music-map";
import {
	holdsWords,
	isSameSong,
	keepMatching,
	plainText,
	searchWords,
	typedArtist,
} from "./music-names";
import { type ItunesRow, itunes } from "./music-previews";
import { MusicSourceError } from "./music-sources";

/**
 * Apple's catalogue for search. Its own search skips many songs, but an artist's
 * list is whole, so a search that names an artist looks through that list too.
 */
const PER_MINUTE = 12;
const ARTIST_SONGS = "200";
const kept = new BoundedTtlCache<ItunesRow[]>(60 * 60_000, 300);

async function ask(
	path: "search" | "lookup",
	params: Record<string, string>,
): Promise<ItunesRow[]> {
	const key = `${path}:${new URLSearchParams(params)}`;
	const known = kept.get(key);
	if (known) return known;
	// Part of Apple's allowance stays free for previews and pages.
	if (!hit("itunes:search", { limit: PER_MINUTE, windowMs: 60_000 }).ok) {
		throw new MusicSourceError("iTunes search limit reached", 429);
	}
	const rows = await itunes(path, params);
	kept.set(key, rows);
	return rows;
}

export const appleSongsOf = (artistId: number) =>
	ask("lookup", {
		id: String(artistId),
		entity: "song",
		limit: ARTIST_SONGS,
	});

async function findArtist(name: string): Promise<number | null> {
	const rows = await ask("search", {
		term: name,
		entity: "musicArtist",
		limit: "5",
	});
	const typed = plainText(name);
	return (
		rows.find((row) => plainText(row.artistName ?? "") === typed)?.artistId ??
		null
	);
}

/** The artist in the results whose whole name was typed, the longest first. */
export function namedArtist(
	rows: readonly ItunesRow[],
	query: string,
): number | null {
	const typed = ` ${plainText(query)} `;
	const named = rows
		.filter((row) => row.artistId && row.artistName)
		.map((row) => ({ id: row.artistId, name: plainText(row.artistName ?? "") }))
		.filter(({ name }) => name.length > 1 && typed.includes(` ${name} `))
		.sort((a, b) => b.name.length - a.name.length);
	return named[0]?.id ?? null;
}

const textOf = (row: ItunesRow) =>
	[row.trackName, row.artistName, row.collectionName] as const;

export async function readAppleSearch(query: string): Promise<ItunesRow[]> {
	const words = searchWords(query);
	const artistName = typedArtist(query);
	const [found, typedId] = await Promise.all([
		ask("search", {
			term: words.join(" "),
			entity: "song,album",
			limit: "100",
		}),
		artistName ? findArtist(artistName) : null,
	]);
	const artistId = typedId ?? namedArtist(found, query);
	const own = artistId ? await appleSongsOf(artistId) : [];
	return keepMatching([...found, ...own], query, textOf);
}

export type AppleSong = SongCard & { albumArtist: string };

export function appleSongs(rows: readonly ItunesRow[]): AppleSong[] {
	return rows.flatMap((row): AppleSong[] => {
		const [track] = readAppleTracks([row]);
		const release = albumOfRow(row);
		return track
			? [
					{
						id: track.songId,
						title: track.title,
						artistName: track.artistName,
						artistId: null,
						albumId: release?.id ?? null,
						albumTitle: release?.title ?? null,
						coverUrl: release?.coverUrl ?? null,
						lengthMs: track.lengthMs,
						isExplicit: isExplicitRow(row),
						albumArtist: release?.artistName ?? track.artistName,
					},
				]
			: [];
	});
}

/** A song row says which album it is on, so it stands for that album too. */
function albumOfRow(row: ItunesRow) {
	return readAppleRelease({
		...row,
		wrapperType: "collection",
		artistName: row.collectionArtistName ?? row.artistName,
	});
}

export function appleAlbums(
	rows: readonly ItunesRow[],
	words: readonly string[],
): AlbumCard[] {
	const albums = new Map<string, AlbumCard>();
	for (const row of rows) {
		if (row.kind === "music-video") continue;
		const release = albumOfRow(row);
		if (!release || albums.has(release.id)) continue;
		if (
			row.wrapperType !== "collection" &&
			!holdsWords(words, release.title, release.artistName)
		) {
			continue;
		}
		const { url: _url, ...known } = release;
		albums.set(release.id, {
			...known,
			artistId: null,
			genres: [],
			listenCount: null,
		});
	}
	return [...albums.values()];
}

/** One song by name, for what plays on a service. */
export async function findAppleSong(playing: {
	title: string;
	artistName: string;
}): Promise<SongCard | null> {
	const pick = (rows: readonly ItunesRow[]) =>
		appleSongs(rows).find((song) => isSameSong(playing, song)) ?? null;
	const main = playing.artistName.split(/\s*[,&]\s*/)[0] ?? "";
	const artistId = await findArtist(main);
	const own = artistId ? pick(await appleSongsOf(artistId)) : null;
	if (own) return own;
	return pick(
		await ask("search", {
			term: searchWords(`${playing.title} ${main}`).join(" "),
			entity: "song",
			limit: "50",
		}),
	);
}
