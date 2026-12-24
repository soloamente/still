import type {
	AlbumTrack,
	ArtistCard,
	MusicDiaryEntry,
	MusicLogFormat,
	MusicLogStatus,
	RecentPlay,
	SyncedState,
} from "./music-types";

/** Only a dropped album says so: anything in the diary was listened to. */
export const statusLabel = (
	status: MusicLogStatus | null | undefined,
): string | null => (status === "shelved" ? "Dropped" : null);

export const FORMAT_LABELS: Record<MusicLogFormat, string> = {
	streaming: "Streaming",
	vinyl: "Vinyl",
	cd: "CD",
	cassette: "Cassette",
	live: "Live",
};

/** 3890683 → `3.9M plays`. */
export const formatPlays = (count: number): string =>
	`${count.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 })} plays`;

/** 215000 → `3:35`. */
export function formatTrackLength(ms: number | null): string | null {
	if (!ms || ms <= 0) return null;
	const total = Math.round(ms / 1000);
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	const seconds = String(total % 60).padStart(2, "0");
	return hours > 0
		? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
		: `${minutes}:${seconds}`;
}

/** 3192000 → `53 min`. */
export function formatAlbumLength(ms: number | null): string | null {
	if (!ms || ms <= 0) return null;
	const minutes = Math.max(1, Math.round(ms / 60_000));
	if (minutes < 60) return `${minutes} min`;
	const rest = minutes % 60;
	return rest
		? `${Math.floor(minutes / 60)} h ${rest} min`
		: `${minutes / 60} h`;
}

export function releaseYear(date: string | null | undefined): string | null {
	return /^\d{4}/.exec(date ?? "")?.[0] ?? null;
}

/** `1997-05-21` → `May 21, 1997`. Partial dates keep what is known. */
export function formatReleaseDate(date: string | null): string | null {
	const match = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(date ?? "");
	if (!match) return null;
	const [, year, month, day] = match;
	if (!month) return year ?? null;
	return new Intl.DateTimeFormat("en-US", {
		year: "numeric",
		month: "long",
		...(day ? { day: "numeric" } : {}),
		timeZone: "UTC",
	}).format(Date.UTC(Number(year), Number(month) - 1, Number(day ?? 1)));
}

/** Tracks per disc, in order. One unnamed group for a single-disc album. */
export function groupByDisc(
	tracks: readonly AlbumTrack[],
): { disc: number; tracks: AlbumTrack[] }[] {
	const discs = new Map<number, AlbumTrack[]>();
	for (const track of tracks) {
		discs.set(track.disc, [...(discs.get(track.disc) ?? []), track]);
	}
	return [...discs]
		.sort(([a], [b]) => a - b)
		.map(([disc, entries]) => ({ disc, tracks: entries }));
}

const SERVICE_HOSTS: { name: string; host: RegExp }[] = [
	{ name: "Spotify", host: /(^|\.)open\.spotify\.com$/ },
	{ name: "Apple Music", host: /(^|\.)(music|itunes)\.apple\.com$/ },
	{ name: "YouTube Music", host: /^music\.youtube\.com$/ },
	{ name: "TIDAL", host: /(^|\.)tidal\.com$/ },
	{ name: "Deezer", host: /(^|\.)deezer\.com$/ },
	{ name: "Bandcamp", host: /(^|\.)bandcamp\.com$/ },
];

/** Only artists have a page there worth linking to. */
const ARTIST_HOSTS: { name: string; host: RegExp }[] = [
	{ name: "SoundCloud", host: /(^|\.)soundcloud\.com$/ },
	{ name: "Last.fm", host: /(^|\.)last\.fm$/ },
];

/** The first link for each service that is really on that service's site. */
function directLinks(links: readonly string[]): Map<string, string> {
	const direct = new Map<string, string>();
	// Old iTunes addresses only stand in for a missing Apple Music one.
	const isOld = (link: string) => Number(link.includes("//itunes.apple.com"));
	for (const link of links.toSorted((a, b) => isOld(a) - isOld(b))) {
		if (!URL.canParse(link)) continue;
		const url = new URL(link);
		if (url.protocol !== "https:" && url.protocol !== "http:") continue;
		const service = [...SERVICE_HOSTS, ...ARTIST_HOSTS].find(({ host }) =>
			host.test(url.hostname),
		);
		if (service && !direct.has(service.name)) direct.set(service.name, link);
	}
	return direct;
}

export type ListenLink = { service: string; url: string; isDirect: boolean };

/** One link per service: straight to the album where known, else a search for it. */
export function listenLinks(
	links: readonly string[],
	title: string,
	artistName: string,
	appleMusicUrl: string | null = null,
): ListenLink[] {
	const query = encodeURIComponent(`${artistName} ${title}`);
	const searches: Record<string, string> = {
		Spotify: `https://open.spotify.com/search/${query}`,
		"Apple Music": `https://music.apple.com/us/search?term=${query}`,
		"YouTube Music": `https://music.youtube.com/search?q=${query}`,
		TIDAL: `https://tidal.com/search?q=${query}`,
		Deezer: `https://www.deezer.com/search/${query}`,
		Bandcamp: `https://bandcamp.com/search?q=${query}`,
	};
	const direct = directLinks([
		...(appleMusicUrl ? [appleMusicUrl] : []),
		...links,
	]);
	return SERVICE_HOSTS.map(({ name }) => ({
		service: name,
		url: direct.get(name) ?? searches[name] ?? "",
		isDirect: direct.has(name),
	}));
}

/**
 * An artist on each service. Bandcamp and SoundCloud only when they are there:
 * a search finds mostly other people's uploads.
 */
export function artistLinks(
	links: readonly string[],
	name: string,
): ListenLink[] {
	const direct = directLinks(links);
	const query = encodeURIComponent(name);
	const searches: Record<string, string> = {
		Spotify: `https://open.spotify.com/search/${query}/artists`,
		"Apple Music": `https://music.apple.com/us/search?term=${query}`,
		"YouTube Music": `https://music.youtube.com/search?q=${query}`,
		TIDAL: `https://tidal.com/search?q=${query}`,
		Deezer: `https://www.deezer.com/search/${query}/artist`,
		"Last.fm": `https://www.last.fm/search/artists?q=${query}`,
	};
	return [...SERVICE_HOSTS, ...ARTIST_HOSTS].flatMap(({ name: service }) => {
		const page = direct.get(service);
		const url = page ?? searches[service];
		return url ? [{ service, url, isDirect: page !== undefined }] : [];
	});
}

/** One row of the People tab. */
const ARTISTS_SHOWN = 5;

const plainName = (text: string): string =>
	text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/**
 * Keeps the artists whose name holds every typed word: the one with exactly that
 * name first, then those with a picture.
 */
export function artistsNamed(
	artists: readonly ArtistCard[],
	query: string,
): ArtistCard[] {
	const typed = plainName(query);
	const words = typed.split(/\s+/).filter(Boolean);
	const found = artists.filter(({ name, alias }) =>
		[name, alias ?? ""].some((known) =>
			words.every((word) => plainName(known).includes(word)),
		),
	);
	const exact = found.find(({ name }) => plainName(name) === typed);
	const rest = found.filter((artist) => artist !== exact);
	return [
		...(exact ? [exact] : []),
		...rest.filter(({ photoUrl }) => photoUrl),
		...rest.filter(({ photoUrl }) => !photoUrl),
	].slice(0, ARTISTS_SHOWN);
}

/** Whether the search was for a music artist and not an actor of that name. */
export function hasArtistLead(
	artists: readonly ArtistCard[],
	castCrew: readonly { name: string; profileUrl: string | null }[],
	query: string,
): boolean {
	const typed = plainName(query);
	const [first] = artists;
	return Boolean(
		first?.photoUrl &&
			plainName(first.name) === typed &&
			!castCrew.some(
				({ name, profileUrl }) => profileUrl && plainName(name) === typed,
			),
	);
}

/** "Hip hop · Japan", or what tells them from others with the name. */
export function artistLine(artist: ArtistCard): string {
	const line = [artist.genre, artist.area].filter(Boolean).join(" · ");
	const text = line || artist.disambiguation || "Music artist";
	return text.charAt(0).toUpperCase() + text.slice(1);
}

export type DiarySong =
	| { kind: "log"; at: string; entry: MusicDiaryEntry }
	| { kind: "play"; at: string | null; play: RecentPlay };

/**
 * Logged songs and synced plays as one list, newest first. Each song shows once:
 * the log wins, then its latest play. Plays older than the logs loaded so far wait
 * for them, so loading more only adds to the end.
 */
export function mergeDiarySongs(
	entries: readonly MusicDiaryEntry[],
	plays: readonly RecentPlay[],
	hasMoreEntries: boolean,
): DiarySong[] {
	const time = (at: string | null) => (at ? new Date(at).getTime() : 0);
	const songKey = (title: string, artist: string) =>
		`${title}|${artist}`.toLowerCase();
	const seen = new Set(
		entries.flatMap(({ song }) =>
			song ? [songKey(song.title, song.artistName)] : [],
		),
	);
	const oldestLoaded = hasMoreEntries
		? time(entries.at(-1)?.listenedAt ?? null)
		: 0;
	const shownPlays = [...plays]
		.sort((a, b) => time(b.playedAt) - time(a.playedAt))
		.filter((play) => {
			const key = songKey(play.title, play.artistName);
			if (seen.has(key) || time(play.playedAt) < oldestLoaded) return false;
			seen.add(key);
			return true;
		});
	return [
		...entries.map(
			(entry): DiarySong => ({ kind: "log", at: entry.listenedAt, entry }),
		),
		...shownPlays.map(
			(play): DiarySong => ({ kind: "play", at: play.playedAt, play }),
		),
	].sort((a, b) => time(b.at) - time(a.at));
}

/** In a connected library or favorited there: not a song to add as if new. */
export const isOwned = (synced: SyncedState | null | undefined): boolean =>
	Boolean(synced?.isFavorite || synced?.libraryOn);
