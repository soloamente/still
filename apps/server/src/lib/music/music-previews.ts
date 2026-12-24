import { BoundedTtlCache } from "../bounded-ttl-cache";
import { hit } from "../rate-limit";
import { cachedRead, cacheRedis } from "../redis-cache";
import { isExplicitRow } from "./music-explicit";
import { isSameAlbum, normalizeTitle } from "./music-map";
import { MusicSourceError, requestJson } from "./music-sources";

/**
 * Apple's 30-second clips. They may only be streamed, beside a link to Apple
 * Music, so the address is passed on and the sound is never stored.
 */
export type AlbumPreviews = {
	appleMusicUrl: string | null;
	songs: {
		songId: string;
		previewUrl: string;
		url: string | null;
		isExplicit: boolean;
	}[];
};

export type ItunesRow = {
	wrapperType?: string;
	kind?: string;
	artistId?: number;
	trackId?: number;
	releaseDate?: string;
	artworkUrl100?: string;
	collectionId?: number;
	collectionName?: string;
	collectionViewUrl?: string;
	collectionArtistName?: string;
	artistName?: string;
	trackName?: string;
	trackNumber?: number;
	trackTimeMillis?: number;
	discNumber?: number;
	previewUrl?: string;
	trackViewUrl?: string;
	/** "explicit", "notExplicit", or "cleaned" for the clean copy of one. */
	trackExplicitness?: string;
};

/** A day: a new album can reach Apple Music at any time. */
const PREVIEW_TTL_SEC = 24 * 60 * 60;
const memory = new BoundedTtlCache<AlbumPreviews>(60 * 60_000, 500);

export async function itunes(
	path: "search" | "lookup",
	params: Record<string, string>,
): Promise<ItunesRow[]> {
	// Apple allows about 20 calls a minute for everyone together.
	if (!hit("itunes", { limit: 18, windowMs: 60_000 }).ok) {
		throw new MusicSourceError("iTunes limit reached", 429);
	}
	const answer = (await requestJson(
		`https://itunes.apple.com/${path}?${new URLSearchParams({ country: "us", ...params })}`,
	)) as { results?: ItunesRow[] };
	return answer.results ?? [];
}

export function matchPreviews(
	tracks: readonly {
		songId: string;
		title: string;
		disc: number;
		position: number;
	}[],
	rows: readonly ItunesRow[],
): AlbumPreviews["songs"] {
	const playable = rows.filter((row) => row.previewUrl && row.trackName);
	return tracks.flatMap((track) => {
		const title = normalizeTitle(track.title);
		const sameTitle = playable.filter(
			(row) => normalizeTitle(row.trackName ?? "") === title,
		);
		const found =
			sameTitle.find(
				(row) =>
					row.trackNumber === track.position &&
					(row.discNumber ?? 1) === track.disc,
			) ?? sameTitle[0];
		return found?.previewUrl
			? [
					{
						songId: track.songId,
						previewUrl: found.previewUrl,
						url: found.trackViewUrl ?? null,
						isExplicit: isExplicitRow(found),
					},
				]
			: [];
	});
}

/** The album's own Apple Music page, from its links. The US store first. */
export function appleAlbumFromLinks(
	links: readonly string[],
): { country: string; collectionId: string } | null {
	const found = links.flatMap((link) => {
		const match = link.match(
			/^https:\/\/(?:music|itunes)\.apple\.com\/([a-z]{2})\/album\/(?:[^/?#]+\/)?(?:id)?(\d+)/,
		);
		return match?.[1] && match[2]
			? [{ country: match[1], collectionId: match[2] }]
			: [];
	});
	return found.find((entry) => entry.country === "us") ?? found[0] ?? null;
}

/** Songs are searched because Apple's album search leaves out new releases. */
async function findAppleAlbum(target: {
	title: string;
	artistName: string;
}): Promise<{ country: string; collectionId: string } | null> {
	const rows = await itunes("search", {
		term: `${target.artistName} ${target.title}`,
		entity: "song",
		limit: "25",
	});
	const match = rows.find((row) =>
		isSameAlbum(target, {
			title: row.collectionName ?? "",
			artistName: row.artistName ?? "",
		}),
	);
	return match?.collectionId
		? { country: "us", collectionId: String(match.collectionId) }
		: null;
}

export async function loadAlbumPreviews(
	target: {
		id: string;
		title: string;
		artistName: string;
		links: readonly string[];
	},
	tracks: readonly {
		songId: string;
		title: string;
		disc: number;
		position: number;
	}[],
): Promise<AlbumPreviews> {
	const cached = memory.get(target.id);
	if (cached) return cached;
	const previews = await cachedRead(
		await cacheRedis(),
		`sense:music:previews:v3:${target.id}`,
		PREVIEW_TTL_SEC,
		async (): Promise<AlbumPreviews> => {
			const match =
				appleAlbumFromLinks(target.links) ?? (await findAppleAlbum(target));
			if (!match) return { appleMusicUrl: null, songs: [] };
			const rows = await itunes("lookup", {
				country: match.country,
				id: match.collectionId,
				entity: "song",
				limit: "200",
			});
			return {
				appleMusicUrl:
					rows.find((row) => row.collectionViewUrl)?.collectionViewUrl ?? null,
				songs: matchPreviews(tracks, rows),
			};
		},
	);
	memory.set(target.id, previews);
	return previews;
}

export async function loadSongPreview(target: {
	id: string;
	title: string;
	artistName: string;
}): Promise<AlbumPreviews> {
	const key = `song:${target.id}`;
	const cached = memory.get(key);
	if (cached) return cached;
	const previews = await cachedRead(
		await cacheRedis(),
		`sense:music:previews:v2:${key}`,
		PREVIEW_TTL_SEC,
		async (): Promise<AlbumPreviews> => {
			const number = target.id.match(/^apple-(\d+)$/)?.[1];
			const rows = number
				? await itunes("lookup", { id: number })
				: await itunes("search", {
						term: `${target.artistName} ${target.title}`,
						entity: "song",
						limit: "15",
					});
			const match = rows.find(
				(row) =>
					row.previewUrl &&
					(number ||
						isSameAlbum(target, {
							title: row.trackName ?? "",
							artistName: row.artistName ?? "",
						})),
			);
			return {
				appleMusicUrl: match?.trackViewUrl ?? null,
				songs: match?.previewUrl
					? [
							{
								songId: target.id,
								previewUrl: match.previewUrl,
								url: match.trackViewUrl ?? null,
								isExplicit: isExplicitRow(match),
							},
						]
					: [],
			};
		},
	);
	memory.set(key, previews);
	return previews;
}
