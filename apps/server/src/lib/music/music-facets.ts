import { album, db } from "@still/db";
import { sql } from "drizzle-orm";
import { BoundedTtlCache } from "../bounded-ttl-cache";
import { cachedRead, cacheRedis } from "../redis-cache";
import { readTaggedAlbums } from "./music-catalogue";
import {
	type AlbumCard,
	coverUrlFromArchive,
	isMbid,
	limitPerArtist,
	luceneEscape,
	topGenres,
} from "./music-map";
import { fetchSongMetadata } from "./music-repository";
import { albumCardFromRow } from "./music-search";
import {
	fetchAlbumMetadata,
	fetchListenCounts,
	listenBrainz,
	musicBrainz,
} from "./music-sources";

/** Albums of one genre or one label, most played first. */
export type MusicFacet = { kind: "genre" | "label"; name: string };

const FACET_TTL_SEC = 24 * 60 * 60;
const RESULT_LIMIT = 60;
const MAX_PER_ARTIST = 3;
const FEW_ALBUMS = 12;
/** Labels have thousands of records and the search can't sort by plays. */
const LABEL_PAGES = 3;
const PAGE = 100;
const memory = new BoundedTtlCache<AlbumCard[]>(30 * 60_000, 200);

export function parseMusicFacet(query: {
	genre?: string;
	label?: string;
}): MusicFacet | null {
	const kind = query.genre ? "genre" : "label";
	const name = (query.genre ?? query.label ?? "").trim().slice(0, 100);
	return name ? { kind, name } : null;
}

async function cardsFor(ids: readonly string[]): Promise<AlbumCard[]> {
	const unique = [...new Set(ids)];
	if (unique.length === 0) return [];
	const [metadata, counts] = await Promise.all([
		fetchAlbumMetadata(unique),
		fetchListenCounts("release-group", unique),
	]);
	return unique.flatMap((id): AlbumCard[] => {
		const found = metadata.get(id);
		const group = found?.release_group;
		const type = group?.type ?? null;
		if (!group?.name || (type !== "Album" && type !== "EP")) return [];
		return [
			{
				id,
				title: group.name,
				artistName: found?.artist?.name ?? "Unknown artist",
				artistId: found?.artist?.artists?.[0]?.artist_mbid ?? null,
				coverUrl: coverUrlFromArchive(group.caa_release_mbid, group.caa_id),
				releaseDate: group.date ?? null,
				type,
				genres: topGenres(found?.tag?.release_group, { genresOnly: true }),
				listenCount: counts.get(id) ?? null,
			},
		];
	});
}

/** ListenBrainz picks well-known songs by tag; their albums are what we show. */
async function genreAlbums(genre: string): Promise<AlbumCard[]> {
	const rows = await listenBrainz<
		{ recording_mbid?: string; source?: string }[]
	>("lb-radio/tags", {
		tag: genre,
		pop_begin: "70",
		pop_end: "100",
		count: "200",
	});
	// Songs tagged only through their artist are often of another genre.
	const songs = rows.flatMap(({ recording_mbid: id, source }) =>
		source !== "artist" && isMbid(id) ? [id] : [],
	);
	const chunks = Array.from({ length: Math.ceil(songs.length / 50) }, (_, i) =>
		songs.slice(i * 50, (i + 1) * 50),
	);
	const answers = await Promise.all(
		chunks.map((ids) => fetchSongMetadata(ids)),
	);
	return cardsFor(
		answers.flatMap((answer) =>
			[...answer.values()].flatMap(({ release }) =>
				isMbid(release?.release_group_mbid) ? [release.release_group_mbid] : [],
			),
		),
	);
}

async function labelAlbums(label: string): Promise<AlbumCard[]> {
	const ids: string[] = [];
	for (let page = 0; page < LABEL_PAGES; page += 1) {
		const answer = await musicBrainz<{
			count?: number;
			releases?: { "release-group"?: { id?: string } }[];
		}>("release", {
			query: `label:"${luceneEscape(label)}" AND status:official AND primarytype:album AND NOT secondarytype:*`,
			limit: String(PAGE),
			offset: String(page * PAGE),
		});
		for (const release of answer?.releases ?? []) {
			const id = release["release-group"]?.id;
			if (isMbid(id)) ids.push(id);
		}
		if ((page + 1) * PAGE >= (answer?.count ?? 0)) break;
	}
	return cardsFor(ids);
}

async function storedAlbums({ kind, name }: MusicFacet): Promise<AlbumCard[]> {
	const matches =
		kind === "label"
			? sql`lower(${album.label}) = ${name.toLowerCase()}`
			: sql`${album.genres} @> ${JSON.stringify([name.toLowerCase()])}::jsonb`;
	const rows = await db
		.select()
		.from(album)
		.where(matches)
		.orderBy(sql`${album.listenCount} DESC NULLS LAST`)
		.limit(RESULT_LIMIT);
	return rows.map(albumCardFromRow);
}

/** Shown when a source is down, but never kept. */
class PartialFacet extends Error {
	constructor(readonly albums: AlbumCard[]) {
		super("only some albums were found");
	}
}

async function readFacet(facet: MusicFacet): Promise<AlbumCard[]> {
	const answers = await Promise.allSettled([
		facet.kind === "genre" ? genreAlbums(facet.name) : labelAlbums(facet.name),
		storedAlbums(facet),
		facet.kind === "genre" ? readTaggedAlbums(facet.name) : [],
	]);
	const found = answers.flatMap((answer) =>
		answer.status === "fulfilled" ? answer.value : [],
	);
	const byId = new Map<string, AlbumCard>();
	for (const card of found) {
		const known = byId.get(card.id);
		// Plays on the popular wall are for one season only: keep the larger count.
		if (!known || (card.listenCount ?? 0) > (known.listenCount ?? 0)) {
			byId.set(card.id, card);
		}
	}
	const albums = limitPerArtist(
		[...byId.values()].sort(
			(a, b) => (b.listenCount ?? 0) - (a.listenCount ?? 0),
		),
		MAX_PER_ARTIST,
	).slice(0, RESULT_LIMIT);
	const failure = answers.find((answer) => answer.status === "rejected");
	if (failure?.status === "rejected") {
		// A handful would read as everything there is, so ask to try again instead.
		if (albums.length < FEW_ALBUMS) throw failure.reason;
		console.warn("[music] part of a filter failed", failure.reason);
		throw new PartialFacet(albums);
	}
	return albums;
}

export async function readMusicFacet(
	facet: MusicFacet,
): Promise<{ albums: AlbumCard[] }> {
	const key = `${facet.kind}:${facet.name.toLowerCase()}`;
	const cached = memory.get(key);
	if (cached) return { albums: cached };
	try {
		const albums = await cachedRead(
			await cacheRedis(),
			`sense:music:facet:v2:${key}`,
			FACET_TTL_SEC,
			() => readFacet(facet),
		);
		memory.set(key, albums);
		return { albums };
	} catch (error) {
		if (error instanceof PartialFacet) return { albums: error.albums };
		throw error;
	}
}
