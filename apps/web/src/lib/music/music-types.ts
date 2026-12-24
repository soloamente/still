import type { ContentVisibility } from "@/components/review/visibility-select";

/** Mirrors the answers of `apps/server/src/routes/music*.ts`. */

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

/** An album in the hero, with what it follows from in the person's own music. */
export type AlbumPick = AlbumCard & {
	reason: { kind: "artist" | "genre"; name: string } | null;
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
	/** Missing when no source says so. */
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

export type MusicLogStatus = "rotation" | "listened" | "shelved";
export type MusicLogFormat = "streaming" | "vinyl" | "cd" | "cassette" | "live";

/** `rating` is in stored tenths, 0-100. */
export type MusicLog = {
	id: string;
	status: MusicLogStatus | null;
	format: MusicLogFormat | null;
	rating: number | null;
	liked: boolean;
	note: string | null;
	visibility: ContentVisibility;
	listenedAt: string;
};

export type AlbumTrack = {
	disc: number;
	position: number;
	songId: string;
	title: string;
	lengthMs: number | null;
	artistName: string | null;
};

export type TrackLog = {
	songId: string;
	logId: string;
	rating: number | null;
	liked: boolean;
};

export type MusicCommunity = {
	/** Already 0-10. */
	averageRating: number | null;
	ratingsCount: number;
	listenersCount: number;
};

/** What a connected service says about a song or album. */
export type SyncedState = {
	isFavorite: boolean;
	libraryOn: MusicProvider | null;
};

export type ArtistLibrary = {
	count: number;
	favorites: number;
	songs: (Pick<
		LibrarySong,
		"externalId" | "provider" | "title" | "artistName" | "coverUrl"
	> & { albumTitle: string | null; isFavorite: boolean })[];
};

export type LibrarySongMark = { songId: string; provider: MusicProvider };

export type AlbumDetail = {
	album: AlbumCard & {
		artists: { mbid: string; name: string; join: string }[];
		secondaryTypes: string[];
		label: string | null;
		links: string[];
		trackCount: number | null;
		durationMs: number | null;
		/** The title as drawn on the cover. */
		logo: ArtistPhoto | null;
	};
	tracks: AlbumTrack[];
	tracksFailed: boolean;
	community: MusicCommunity;
	viewer: {
		log: MusicLog | null;
		isSaved: boolean;
		trackLogs: TrackLog[];
		/** The connected service whose library has this album. */
		libraryOn: MusicProvider | null;
		/** Songs favorited on a connected service. */
		syncedFavorites: string[];
		/** Songs in a connected library, with the service they are on. */
		librarySongs: LibrarySongMark[];
	};
};

export type SongDetail = {
	song: Pick<SongCard, "id" | "title" | "artistName" | "artistId" | "lengthMs">;
	album: AlbumCard | null;
	community: MusicCommunity;
	viewer: {
		log: MusicLog | null;
		isSyncedFavorite: boolean;
		libraryOn: MusicProvider | null;
	};
};

export type ArtistFavoriteState = {
	isFavorite: boolean;
	alertsEnabled: boolean;
};

export type FavoriteArtist = {
	id: string;
	name: string;
	photoUrl: string | null;
	alertsEnabled: boolean;
};

export type ArtistPhoto = {
	url: string;
	pageUrl: string;
	author: string | null;
	license: string | null;
};

export type ArtistAbout = {
	photo: ArtistPhoto | null;
	banner: ArtistPhoto | null;
	/** Their name as a logo or a signature. */
	logo: ArtistPhoto | null;
	bio: { text: string; url: string } | null;
};

export type ArtistTopSongs = {
	songs: (SongCard & { listenCount: number })[];
	viewer: {
		trackLogs: TrackLog[];
		syncedFavorites: string[];
		librarySongs: LibrarySongMark[];
	};
};

export type ArtistEvent = {
	id: string;
	name: string;
	/** `2027-07-07` */
	date: string;
	endDate: string | null;
	/** `18:00`, where it is held. */
	time: string | null;
	venue: string | null;
	city: string | null;
	countryCode: string | null;
	url: string;
};

export type ArtistDetail = {
	/** Null when it wasn't found in time for the page. */
	about: ArtistAbout | null;
	id: string;
	name: string;
	disambiguation: string | null;
	kind: string | null;
	area: string | null;
	beginYear: number | null;
	endYear: number | null;
	genres: string[];
	/** Their own pages on streaming services. */
	links: string[];
	albums: AlbumCard[];
	eps: AlbumCard[];
	other: AlbumCard[];
};

export type ArtistVideo = {
	id: string;
	title: string;
	artistName: string;
	year: number | null;
	imageUrl: string | null;
	/** About 30 seconds. Null when it is explicit and the person may not play it. */
	clipUrl: string | null;
	isExplicit: boolean;
	url: string;
};

export type ArtistCatalogue = {
	latest: AlbumCard | null;
	albums: AlbumCard[];
	singles: AlbumCard[];
	live: AlbumCard[];
	other: AlbumCard[];
	appearsOn: AlbumCard[];
	videos: ArtistVideo[];
	explicitAccess: ExplicitAccess;
};

export type AlbumPreviews = {
	appleMusicUrl: string | null;
	songs: {
		songId: string;
		/** Null when the song is explicit and the person may not play it. */
		previewUrl: string | null;
		url: string | null;
		isExplicit: boolean;
	}[];
	explicitAccess: ExplicitAccess | null;
};

/** Whether the person may play explicit songs, or what is missing. */
export type ExplicitAccess = "allowed" | "sign-in" | "birth-date" | "under-18";

export type MusicNote = MusicLog & {
	handle: string;
	displayName: string | null;
	isOwn: boolean;
};

/** Played often lately. `playCount` is the last 30 days. */
export type Rotation = {
	albums: {
		provider: MusicProvider;
		title: string;
		artistName: string;
		coverUrl: string | null;
		albumId: string | null;
		playCount: number;
	}[];
	songs: {
		provider: MusicProvider;
		title: string;
		artistName: string;
		albumTitle: string | null;
		coverUrl: string | null;
		url: string | null;
		playCount: number;
	}[];
};

export type MusicDiaryEntry = MusicLog & {
	song: { id: string; title: string; artistName: string } | null;
	album: AlbumCard | null;
};

export type MusicProvider =
	| "spotify"
	| "apple"
	| "lastfm"
	| "listenbrainz"
	| "cider";

export type MusicConnection = {
	provider: MusicProvider;
	/** False until the service's keys are set on the server. */
	isAvailable: boolean;
	canShowListening: boolean;
	isConnected: boolean;
	accountName: string | null;
	needsReconnect: boolean;
	showListening: boolean;
	lastSyncedAt: string | null;
};

export type LibraryAlbum = {
	provider: MusicProvider;
	externalId: string;
	title: string;
	artistName: string;
	coverUrl: string | null;
	url: string | null;
	playCount: number | null;
	albumId: string | null;
	/** Already in the diary as a log, or from another service. */
	isRepeat: boolean;
};

export type RecentPlay = {
	provider: MusicProvider;
	title: string;
	artistName: string;
	coverUrl: string | null;
	url: string | null;
	/** Null when the service doesn't say (Apple Music). */
	playedAt: string | null;
};

/** A song in a connected service's library. */
export type LibrarySong = Omit<RecentPlay, "playedAt"> & {
	externalId: string;
	isFavorite: boolean;
};

export type NowListening = {
	provider: MusicProvider;
	title: string;
	artistName: string;
	albumTitle: string | null;
	coverUrl: string | null;
	url: string | null;
	albumId: string | null;
	/** False while paused, for services that say so. */
	isPlaying: boolean;
	/** Only from Cider, where Sense can also change it. */
	isFavorite?: boolean;
};

export const PROVIDER_NAMES: Record<MusicProvider, string> = {
	spotify: "Spotify",
	apple: "Apple Music",
	lastfm: "Last.fm",
	listenbrainz: "ListenBrainz",
	cider: "Cider",
};
