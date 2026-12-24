import type { MusicArtistCredit } from "@still/db";

/** What a grid tile needs. Same shape from every source. */
export type AlbumCard = {
	id: string;
	title: string;
	artistName: string;
	artistId: string | null;
	coverUrl: string | null;
	releaseDate: string | null;
	type: string | null;
	genres: string[];
	listenCount: number | null;
};

export type SongCard = {
	id: string;
	title: string;
	artistName: string;
	artistId: string | null;
	albumId: string | null;
	albumTitle: string | null;
	coverUrl: string | null;
	lengthMs: number | null;
	/** Only set by sources that say so. */
	isExplicit?: boolean;
};

export type ArtistCard = {
	id: string;
	name: string;
	disambiguation: string | null;
	/** A photo of them, or a cover of theirs. */
	photoUrl?: string | null;
	genre?: string | null;
	area?: string | null;
	/** The name that was typed, when it isn't the one shown: 長谷川白紙. */
	alias?: string;
};

const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isMbid(value: unknown): value is string {
	return typeof value === "string" && MBID.test(value);
}

/** An album or song here: MusicBrainz's id, or Apple's number when only Apple has it. */
export function isMusicId(value: unknown): value is string {
	return (
		isMbid(value) ||
		(typeof value === "string" && /^apple-\d{1,15}$/.test(value))
	);
}

/** Cover Art Archive address of one scan, or null when there is none. */
export function coverUrlFromArchive(
	releaseMbid: string | null | undefined,
	caaId: number | string | null | undefined,
): string | null {
	if (!isMbid(releaseMbid) || caaId == null || !/^\d+$/.test(String(caaId))) {
		return null;
	}
	return `https://coverartarchive.org/release/${releaseMbid}/${caaId}`;
}

/** Cover of an album when only the release group is known. May turn out empty. */
export function coverUrlFromAlbum(albumMbid: string): string {
	return `https://coverartarchive.org/release-group/${albumMbid}/front`;
}

/** Year from `YYYY`, `YYYY-MM` or `YYYY-MM-DD`. */
export function releaseYear(date: string | null | undefined): number | null {
	const match = /^(\d{4})/.exec(date ?? "");
	return match ? Number(match[1]) : null;
}

export type MbArtistCredit = {
	name?: string;
	joinphrase?: string;
	artist?: { id?: string; name?: string };
};

export function mapArtistCredit(
	credit: readonly MbArtistCredit[] | null | undefined,
): MusicArtistCredit[] {
	return (credit ?? []).flatMap((entry) => {
		const mbid = entry.artist?.id;
		const name = entry.name ?? entry.artist?.name;
		return isMbid(mbid) && name
			? [{ mbid, name, join: entry.joinphrase ?? "" }]
			: [];
	});
}

export function artistCreditName(credit: readonly MusicArtistCredit[]): string {
	return credit
		.map((entry) => `${entry.name}${entry.join}`)
		.join("")
		.trim();
}

/** Most used genre names first; loose tags (countries, moods) are left out. */
export function topGenres(
	tags:
		| readonly {
				name?: string;
				tag?: string;
				count?: number;
				genre_mbid?: string;
		  }[]
		| null
		| undefined,
	{ genresOnly = false, max = 6 } = {},
): string[] {
	const names = [...(tags ?? [])]
		.filter((tag) => (genresOnly ? Boolean(tag.genre_mbid) : true))
		.sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
		.map((tag) => (tag.name ?? tag.tag ?? "").trim().toLowerCase())
		.filter(Boolean);
	return [...new Set(names)].slice(0, max);
}

export type MbRelease = {
	id?: string;
	title?: string;
	"artist-credit"?: MbArtistCredit[];
	relations?: { url?: { resource?: string } }[];
	"label-info"?: { label?: { name?: string } | null }[];
	"release-group"?: {
		"first-release-date"?: string;
		"primary-type"?: string | null;
		"secondary-types"?: string[];
		genres?: { name?: string; count?: number }[];
	};
	media?: {
		position?: number;
		tracks?: {
			position?: number;
			title?: string;
			length?: number | null;
			recording?: { id?: string; title?: string; length?: number | null };
			"artist-credit"?: MbArtistCredit[];
		}[];
	}[];
};

export type MappedTrack = {
	disc: number;
	position: number;
	songId: string;
	title: string;
	lengthMs: number | null;
	artists: MusicArtistCredit[];
};

/** Track list of one pressing. Tracks without a recording id can't be logged, so they are dropped. */
export function mapReleaseTracks(release: MbRelease): MappedTrack[] {
	return (release.media ?? []).flatMap((medium, mediumIndex) =>
		(medium.tracks ?? []).flatMap((track, trackIndex) => {
			const songId = track.recording?.id;
			const title = track.title ?? track.recording?.title;
			if (!isMbid(songId) || !title) return [];
			return [
				{
					disc: medium.position ?? mediumIndex + 1,
					position: track.position ?? trackIndex + 1,
					songId,
					title,
					lengthMs: track.length ?? track.recording?.length ?? null,
					artists: mapArtistCredit(track["artist-credit"]),
				},
			];
		}),
	);
}

/** Letters and digits only, without "(Deluxe)", "feat." and remaster notes. */
export function normalizeTitle(value: string): string {
	return value
		.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/[([].*?[)\]]/g, " ")
		.replace(
			/\s[-–—]\s.*\b(remaster(ed)?|deluxe|edition|version|ep|single)\b.*$/u,
			" ",
		)
		.replace(/\b(feat|ft|featuring)\b.*$/u, " ")
		.replace(/&/g, " and ")
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim();
}

/** Whether an outside album and a Sense album are the same record. */
export function isSameAlbum(
	a: { title: string; artistName: string },
	b: { title: string; artistName: string },
): boolean {
	const titleA = normalizeTitle(a.title);
	const titleB = normalizeTitle(b.title);
	if (!titleA || titleA !== titleB) return false;
	const artistA = normalizeTitle(a.artistName);
	const artistB = normalizeTitle(b.artistName);
	if (!artistA || !artistB) return false;
	return (
		artistA === artistB ||
		artistA.startsWith(`${artistB} `) ||
		artistB.startsWith(`${artistA} `)
	);
}

/**
 * Marks synced albums the diary already shows: ones the person logged, and ones
 * an earlier row brought in from another service.
 */
export function markRepeats<
	T extends { title: string; artistName: string; albumId: string | null },
>(
	albums: readonly T[],
	logged: readonly { title: string; artistName: string; id: string }[],
): (T & { isRepeat: boolean })[] {
	const ids = new Set(logged.map(({ id }) => id));
	const byTitle = new Map<string, { title: string; artistName: string }[]>();
	const remember = (entry: { title: string; artistName: string }) => {
		const key = normalizeTitle(entry.title);
		byTitle.set(key, [...(byTitle.get(key) ?? []), entry]);
	};
	for (const entry of logged) remember(entry);
	return albums.map((album) => {
		const isRepeat =
			(album.albumId !== null && ids.has(album.albumId)) ||
			(byTitle.get(normalizeTitle(album.title)) ?? []).some((known) =>
				isSameAlbum(known, album),
			);
		if (!isRepeat) {
			remember(album);
			if (album.albumId) ids.add(album.albumId);
		}
		return { ...album, isRepeat };
	});
}

/** Keeps the order, drops repeats, and stops one act filling the wall. */
export function limitPerArtist(
	cards: readonly AlbumCard[],
	maxPerArtist: number,
): AlbumCard[] {
	const seen = new Set<string>();
	const perArtist = new Map<string, number>();
	return cards.filter((card) => {
		if (seen.has(card.id)) return false;
		seen.add(card.id);
		const artist = card.artistId ?? card.artistName.toLowerCase();
		const count = perArtist.get(artist) ?? 0;
		if (count >= maxPerArtist) return false;
		perArtist.set(artist, count + 1);
		return true;
	});
}

/** Quotes user text for a MusicBrainz search, so `AC/DC` or `(` can't break it. */
export function luceneEscape(value: string): string {
	return value.replace(/[+\-!(){}[\]^"~*?:\\/&|]/g, "\\$&").trim();
}

const STREAMING_HOSTS = [
	"open.spotify.com",
	"music.apple.com",
	"music.youtube.com",
	"tidal.com",
	"listen.tidal.com",
	"www.deezer.com",
	"music.amazon.com",
	"soundcloud.com",
	"bandcamp.com",
	"itunes.apple.com",
	"last.fm",
];

/** Streaming pages among MusicBrainz links. Anything else is ignored. */
export function streamingLinks(
	relations: MbRelease["relations"] | null | undefined,
): string[] {
	const links = (relations ?? []).flatMap((relation) => {
		const raw = relation.url?.resource;
		if (!raw || !URL.canParse(raw)) return [];
		const url = new URL(raw);
		const isKnown = STREAMING_HOSTS.some(
			(host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
		);
		return url.protocol === "https:" && isKnown ? [url.href] : [];
	});
	return [...new Set(links)];
}
