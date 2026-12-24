import type { AlbumCard } from "./music-map";
import { normalizeTitle } from "./music-map";

/** One thing a person did with some music, good (above 0) or bad (below 0). */
export type TasteSignal = {
	artistName: string;
	artistId: string | null;
	genres: readonly string[];
	weight: number;
};

export type AlbumPick = AlbumCard & {
	/** What the pick follows from. Null for an album that is only popular. */
	reason: { kind: "artist" | "genre"; name: string } | null;
};

/** 0 to 100: a 6 says nothing, a 10 is worth 2 and a 2 costs 2. */
const NEUTRAL_RATING = 60;
const RATING_STEP = 20;
/** Scores and hearts for a song say less than those for a whole album. */
const SONG_SHARE = 0.5;

export function logWeight(log: {
	rating: number | null;
	liked: boolean;
	status: string | null;
	isSong: boolean;
}): number {
	const score =
		log.rating === null ? 0 : (log.rating - NEUTRAL_RATING) / RATING_STEP;
	const heart = log.liked ? 1.5 : 0;
	const status =
		log.status === "rotation" ? 0.75 : log.status === "shelved" ? -0.75 : 0;
	return (score + heart + status) * (log.isSong ? SONG_SHARE : 1);
}

const artistKey = (name: string) => normalizeTitle(name) || name.toLowerCase();
/** Many small signs add up, but never past 2. */
const soften = (sum: number) => 2 * Math.tanh(sum / 2);
const GENRES_READ = 4;

type Leaning = { name: string; id: string | null; sum: number };

export type Taste = {
	artists: ReadonlyMap<string, Leaning>;
	genres: ReadonlyMap<string, number>;
};

/**
 * `pool` lends its genres to artists the signals only know by name, like the
 * favorites from a connected service.
 */
export function readTaste(
	signals: readonly TasteSignal[],
	pool: readonly AlbumCard[],
): Taste {
	const poolGenres = new Map<string, readonly string[]>();
	for (const card of pool) {
		const key = artistKey(card.artistName);
		if (card.genres.length > 0 && !poolGenres.has(key)) {
			poolGenres.set(key, card.genres);
		}
	}
	const artists = new Map<string, Leaning>();
	for (const signal of signals) {
		const key = artistKey(signal.artistName);
		if (key === NO_ARTIST) continue;
		const known = artists.get(key);
		artists.set(key, {
			name: known?.name ?? signal.artistName,
			id: known?.id ?? signal.artistId,
			sum: (known?.sum ?? 0) + signal.weight,
		});
	}
	const genres = new Map<string, number>();
	for (const signal of signals) {
		const key = artistKey(signal.artistName);
		const own =
			signal.genres.length > 0 ? signal.genres : (poolGenres.get(key) ?? []);
		own.slice(0, GENRES_READ).forEach((genre, place) => {
			const share = signal.weight / (place + 1);
			genres.set(genre, (genres.get(genre) ?? 0) + share);
		});
	}
	return { artists, genres };
}

/** Artists to look up for more albums, most liked first. */
export function favoriteArtistIds(taste: Taste, limit: number): string[] {
	return [...taste.artists.values()]
		.filter((artist) => artist.sum >= 1)
		.sort((a, b) => b.sum - a.sum)
		.flatMap((artist) => artist.id ?? [])
		.slice(0, limit);
}

/** How telling a genre is: "rock" is on nearly everything, "slowcore" isn't. */
function genreRarity(pool: readonly AlbumCard[]): (genre: string) => number {
	const counts = new Map<string, number>();
	for (const card of pool) {
		for (const genre of new Set(card.genres.slice(0, GENRES_READ))) {
			counts.set(genre, (counts.get(genre) ?? 0) + 1);
		}
	}
	const most = Math.log(pool.length + 1) || 1;
	return (genre) =>
		Math.log((pool.length + 1) / ((counts.get(genre) ?? 0) + 1)) / most;
}

/** The same small number for a day, so the row is new tomorrow and calm today. */
export function dailyLuck(seed: string): number {
	let hash = 2166136261;
	for (const char of seed) {
		hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 16777619);
	}
	return (hash >>> 0) / 2 ** 32;
}

const ARTIST_SHARE = 1.2;
const POPULAR_SHARE = 0.25;
const LUCK_SHARE = 0.35;
/** Each album already picked with the same main genre costs this much. */
const SAME_GENRE_COST = 0.2;
const MAX_PER_ARTIST = 2;
const MIN_SCORE = 0.15;
/** The rest of the row is for artists the person hasn't said anything about. */
const LIKED_ARTIST_SHARE = 2 / 3;
/** The credit on compilations: liking one says nothing about the next. */
const NO_ARTIST = "various artists";

type Scored = { pick: AlbumPick; score: number };

function scoreAlbum(
	card: AlbumCard,
	taste: Taste,
	rarity: (genre: string) => number,
): Scored {
	const leaning = taste.artists.get(artistKey(card.artistName));
	const artist = leaning ? soften(leaning.sum) * ARTIST_SHARE : 0;
	const parts = card.genres.slice(0, GENRES_READ).map((name, place) => ({
		name,
		value:
			(soften(taste.genres.get(name) ?? 0) * rarity(name)) /
			Math.sqrt(place + 1),
	}));
	const genre = parts.reduce((sum, part) => sum + part.value, 0);
	const best = parts.toSorted((a, b) => b.value - a.value)[0];
	const reason: AlbumPick["reason"] =
		leaning && leaning.sum > 0
			? { kind: "artist", name: card.artistName }
			: best && best.value > 0
				? { kind: "genre", name: best.name }
				: null;
	return { pick: { ...card, reason }, score: artist + genre };
}

/** Best first, without letting one artist or one genre take the whole row. */
export function pickAlbums(input: {
	pool: readonly AlbumCard[];
	taste: Taste;
	isKnown: (card: AlbumCard) => boolean;
	/** Changes once a day. */
	seed: string;
	limit: number;
}): AlbumPick[] {
	const { pool, taste, seed, limit } = input;
	const rarity = genreRarity(pool);
	// One record can be listed twice, as separate editions.
	const seen = new Set<string>();
	const unique = pool.filter((card) => {
		const key = `${artistKey(card.artistName)}|${normalizeTitle(card.title) || card.id}`;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
	let left = unique
		.filter(
			(card) =>
				card.coverUrl &&
				artistKey(card.artistName) !== NO_ARTIST &&
				!input.isKnown(card),
		)
		.map((card) => scoreAlbum(card, taste, rarity))
		// Taste decides who gets in; being popular and luck only change the order.
		.filter(({ pick, score }) => pick.reason && score >= MIN_SCORE)
		.map(({ pick, score }) => ({
			pick,
			score:
				score +
				(POPULAR_SHARE * Math.log10((pick.listenCount ?? 0) + 1)) / 8 +
				LUCK_SHARE * dailyLuck(`${seed}:${pick.id}`),
		}));
	const picks: AlbumPick[] = [];
	const perArtist = new Map<string, number>();
	const perGenre = new Map<string, number>();
	const maxLiked = Math.ceil(limit * LIKED_ARTIST_SHARE);
	let liked = 0;
	const cost = ({ genres }: AlbumPick) =>
		SAME_GENRE_COST * (perGenre.get(genres[0] ?? "") ?? 0);
	while (picks.length < limit && left.length > 0) {
		const next = left.reduce((best, entry) =>
			entry.score - cost(entry.pick) > best.score - cost(best.pick)
				? entry
				: best,
		);
		const artist = artistKey(next.pick.artistName);
		const count = (perArtist.get(artist) ?? 0) + 1;
		const genre = next.pick.genres[0] ?? "";
		picks.push(next.pick);
		if (next.pick.reason?.kind === "artist") liked += 1;
		perArtist.set(artist, count);
		perGenre.set(genre, (perGenre.get(genre) ?? 0) + 1);
		left = left.filter(
			(entry) =>
				entry !== next &&
				(liked < maxLiked || entry.pick.reason?.kind !== "artist") &&
				(count < MAX_PER_ARTIST || artistKey(entry.pick.artistName) !== artist),
		);
	}
	return picks;
}
