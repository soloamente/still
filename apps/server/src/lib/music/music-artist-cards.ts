import { cachedRead, cacheRedis } from "../redis-cache";
import { type ArtistCard, isMbid, topGenres } from "./music-map";
import { storedCoversOf } from "./music-repository";
import { listenBrainz, requestJson } from "./music-sources";

/** Artists with a face and what they play, for the People tab of search. */

type LbArtist = {
	artist_mbid?: string;
	area?: string;
	rels?: { wikidata?: string };
	tag?: { artist?: { tag?: string; count?: number; genre_mbid?: string }[] };
};

/** Wikimedia answers with up to this many pictures at once. */
const BATCH = 50;
const PHOTO_WIDTH = "330";
const POPULAR_SHOWN = 10;
const POPULAR_TTL_SEC = 24 * 60 * 60;

/** Photos by Wikidata item, from the one on each item. */
async function readPhotos(
	items: readonly string[],
): Promise<Map<string, string>> {
	if (items.length === 0) return new Map();
	const answer = (await requestJson(
		`https://www.wikidata.org/w/api.php?${new URLSearchParams({
			action: "query",
			format: "json",
			titles: items.slice(0, BATCH).join("|"),
			prop: "pageimages",
			piprop: "thumbnail",
			pithumbsize: PHOTO_WIDTH,
			pilimit: String(BATCH),
		})}`,
	)) as {
		query?: {
			pages?: Record<
				string,
				{ title?: string; thumbnail?: { source?: string } }
			>;
		};
	};
	return new Map(
		Object.values(answer.query?.pages ?? {}).flatMap(({ title, thumbnail }) =>
			// An SVG is a logo, not a face.
			title && thumbnail?.source && !/\.svg\//i.test(thumbnail.source)
				? // Wikimedia adds its own tracking after the "?".
					[[title, thumbnail.source.split("?")[0] ?? ""] as const]
				: [],
		),
	);
}

export type Dressed = { artists: ArtistCard[]; isWhole: boolean };

/** Adds photo, genre and country. Missing sources leave the plain name. */
export async function dressArtists(
	artists: readonly ArtistCard[],
): Promise<Dressed> {
	const ids = artists.map(({ id }) => id).slice(0, BATCH);
	if (ids.length === 0) return { artists: [], isWhole: true };
	let isWhole = true;
	const failed =
		<T>(fallback: T) =>
		(error: unknown): T => {
			console.warn("[music] artist details unavailable", error);
			isWhole = false;
			return fallback;
		};
	const [rows, covers] = await Promise.all([
		listenBrainz<(LbArtist | null)[]>("metadata/artist/", {
			artist_mbids: ids.join(","),
			inc: "tag",
		}).catch(failed<(LbArtist | null)[]>([])),
		storedCoversOf(ids).catch(failed(new Map<string, string>())),
	]);
	const byId = new Map(rows.map((row) => [row?.artist_mbid, row]));
	const itemOf = (id: string) =>
		byId.get(id)?.rels?.wikidata?.match(/Q\d+$/)?.[0];
	const photos = await readPhotos(ids.flatMap((id) => itemOf(id) ?? [])).catch(
		failed(new Map<string, string>()),
	);
	return {
		artists: artists.map((artist) => {
			const row = byId.get(artist.id);
			return {
				...artist,
				photoUrl:
					photos.get(itemOf(artist.id) ?? "") ?? covers.get(artist.id) ?? null,
				genre: topGenres(row?.tag?.artist, { genresOnly: true })[0] ?? null,
				area: row?.area ?? null,
			};
		}),
		isWhole,
	};
}

type SitewideArtists = {
	payload?: { artists?: { artist_mbid?: string; artist_name?: string }[] };
};

class PartialPopular extends Error {
	constructor(readonly artists: ArtistCard[]) {
		super("popular artists without all their details");
	}
}

/** The artists most played last month, before anything is typed. */
export async function readPopularArtists(): Promise<ArtistCard[]> {
	try {
		return await cachedRead(
			await cacheRedis(),
			"sense:music:popular-artists:v2",
			POPULAR_TTL_SEC,
			async () => {
				const answer = await listenBrainz<SitewideArtists>(
					"stats/sitewide/artists",
					{ range: "month", count: "25" },
				);
				const found = (answer.payload?.artists ?? []).flatMap(
					({ artist_mbid: id, artist_name: name }): ArtistCard[] =>
						isMbid(id) && name ? [{ id, name, disambiguation: null }] : [],
				);
				const { artists, isWhole } = await dressArtists(found);
				const shown = artists
					.filter(({ photoUrl, genre }) => photoUrl && genre !== "audio drama")
					.slice(0, POPULAR_SHOWN);
				if (!isWhole) throw new PartialPopular(shown);
				return shown;
			},
		);
	} catch (error) {
		if (error instanceof PartialPopular) return error.artists;
		throw error;
	}
}
