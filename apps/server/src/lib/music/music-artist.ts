import { BoundedTtlCache } from "../bounded-ttl-cache";
import { cachedRead, cacheRedis } from "../redis-cache";
import {
	type AlbumCard,
	coverUrlFromArchive,
	isMbid,
	releaseYear,
	streamingLinks,
	topGenres,
} from "./music-map";
import {
	fetchAlbumMetadata,
	fetchListenCounts,
	musicBrainz,
} from "./music-sources";

export type ArtistDetail = {
	id: string;
	name: string;
	disambiguation: string | null;
	/** "Person" or "Group", when known. */
	kind: string | null;
	area: string | null;
	beginYear: number | null;
	endYear: number | null;
	genres: string[];
	/** Their own pages on streaming services. */
	links: string[];
	/** The same artist on Wikidata, `Q1744`. */
	wikidataId: string | null;
	albums: AlbumCard[];
	eps: AlbumCard[];
	/** Live albums, compilations, soundtracks and the like. */
	other: AlbumCard[];
};

type MbArtist = {
	id?: string;
	name?: string;
	type?: string;
	disambiguation?: string;
	area?: { name?: string } | null;
	"life-span"?: { begin?: string | null; end?: string | null };
	genres?: { name?: string; count?: number }[];
	relations?: { type?: string; url?: { resource?: string } }[];
};

export type MbArtistGroup = {
	id?: string;
	title?: string;
	"first-release-date"?: string;
	"primary-type"?: string;
	"secondary-types"?: string[];
};

const ARTIST_TTL_SEC = 3 * 24 * 60 * 60;
const memory = new BoundedTtlCache<ArtistDetail>(60 * 60_000, 200);

/** One card per release group, in the same order, with cover, genres and plays. */
export async function albumCardsOf(
	groups: readonly MbArtistGroup[],
	fallback: { name: string; id: string | null },
): Promise<AlbumCard[]> {
	const ids = groups.map((group) => String(group.id));
	const [metadata, counts] = await Promise.all([
		ids.length > 0
			? fetchAlbumMetadata(ids).catch(() => new Map())
			: Promise.resolve(new Map()),
		fetchListenCounts("release-group", ids),
	]);
	return groups.map((group) => {
		const id = String(group.id);
		const extra = metadata.get(id);
		return {
			id,
			title: group.title ?? "",
			artistName: extra?.artist?.name ?? fallback.name,
			artistId: fallback.id,
			coverUrl: coverUrlFromArchive(
				extra?.release_group?.caa_release_mbid,
				extra?.release_group?.caa_id,
			),
			releaseDate: group["first-release-date"] || null,
			type: group["primary-type"] ?? null,
			genres: topGenres(extra?.tag?.release_group, { genresOnly: true }),
			listenCount: counts.get(id) ?? null,
		};
	});
}

async function readArtist(id: string): Promise<ArtistDetail | null> {
	const [artist, browse] = await Promise.all([
		musicBrainz<MbArtist>(`artist/${id}`, { inc: "genres+url-rels" }),
		musicBrainz<{ "release-groups"?: MbArtistGroup[] }>("release-group", {
			artist: id,
			type: "album|ep",
			limit: "100",
		}),
	]);
	if (!artist?.name) return null;
	const name = artist.name;
	const groups = (browse?.["release-groups"] ?? []).filter(
		(group) => isMbid(group.id) && group.title,
	);
	const cards = await albumCardsOf(groups, { name, id });
	const entries = groups
		.flatMap((group, index) => {
			const card = cards[index];
			return card
				? [{ card, isStudio: (group["secondary-types"] ?? []).length === 0 }]
				: [];
		})
		.sort((a, b) =>
			(b.card.releaseDate ?? "").localeCompare(a.card.releaseDate ?? ""),
		);
	const pick = (test: (entry: (typeof entries)[number]) => boolean) =>
		entries.filter(test).map((entry) => entry.card);
	return {
		id,
		name,
		disambiguation: artist.disambiguation || null,
		kind: artist.type ?? null,
		area: artist.area?.name ?? null,
		beginYear: releaseYear(artist["life-span"]?.begin),
		endYear: releaseYear(artist["life-span"]?.end),
		genres: topGenres(artist.genres),
		links: streamingLinks(artist.relations),
		wikidataId:
			artist.relations
				?.find(({ type }) => type === "wikidata")
				?.url?.resource?.match(/Q\d+$/)?.[0] ?? null,
		albums: pick((entry) => entry.isStudio && entry.card.type === "Album"),
		eps: pick((entry) => entry.isStudio && entry.card.type === "EP"),
		other: pick((entry) => !entry.isStudio),
	};
}

export async function loadArtistDetail(
	id: string,
): Promise<ArtistDetail | null> {
	const cached = memory.get(id);
	if (cached) return cached;
	const detail = await cachedRead(
		await cacheRedis(),
		`sense:music:artist:v3:${id}`,
		ARTIST_TTL_SEC,
		() => readArtist(id),
	);
	if (detail) memory.set(id, detail);
	return detail;
}
