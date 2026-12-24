/**
 * "Picked for you" on /games — pure scoring. Seeds are the patron's own game
 * logs; candidates are IGDB `similar_games` of those seeds.
 */

/** Weight on genre overlap next to the "similar to a game you loved" signal. */
const GENRE_BONUS = 0.25;
/** The daily hero rotates through this many of the best picks (same as the /home Today pick). */
export const DAILY_PICK_POOL = 12;

export type GameLogSignal = {
	igdbId: number;
	title: string;
	/** Stored tenths 0–100, or null when unrated. */
	rating: number | null;
	status: "playing" | "finished" | "dropped" | null;
};

export type ForYouSeed = {
	igdbId: number;
	title: string;
	weight: number;
	genreIds: number[];
};

export type ForYouCandidate = {
	igdbId: number;
	title: string;
	genreIds: number[];
	/** IGDB total_rating_count — tie-breaker only. */
	popularity: number;
};

export type RankedForYou = ForYouCandidate & {
	score: number;
	because: string;
	/** Every seed this game is similar to, best liked first. */
	becauseIds: number[];
};

/** How strongly a log says "more like this". Dropped games never seed picks. */
export function seedWeight(
	log: Pick<GameLogSignal, "rating" | "status">,
): number {
	if (log.status === "dropped") return 0;
	if (log.rating != null) return Math.max(0, Math.min(1, log.rating / 100));
	if (log.status === "finished") return 0.7;
	if (log.status === "playing") return 0.5;
	return 0.4;
}

/** Strongest positive logs first (a rating below 50 is not a recommendation signal). */
export function pickSeedGames(
	logs: readonly GameLogSignal[],
	max: number,
): GameLogSignal[] {
	return logs
		.map((log) => ({ log, weight: seedWeight(log) }))
		.filter(({ weight }) => weight >= 0.5)
		.sort((a, b) => b.weight - a.weight)
		.slice(0, max)
		.map(({ log }) => log);
}

/** Stored tenths: 7.0 and up counts as liked. */
const LIKED_RATING = 70;

/**
 * The seeds worth naming as the reason for a pick: games rated below 7 are left
 * out, unless they are the only ones.
 */
export function likedSeedIds(
	ids: readonly number[],
	logs: readonly GameLogSignal[],
): number[] {
	const ratingById = new Map(logs.map((log) => [log.igdbId, log.rating]));
	const liked = ids.filter((id) => (ratingById.get(id) ?? 100) >= LIKED_RATING);
	return liked.length > 0 ? liked : ids.slice(0, 1);
}

export function scoreForYouCandidates(input: {
	seeds: readonly ForYouSeed[];
	/** Seed igdbId → IGDB similar_games ids. */
	similarBySeed: ReadonlyMap<number, readonly number[]>;
	candidates: readonly ForYouCandidate[];
	/** Logged or wishlisted — never suggested back. */
	ownedIds: ReadonlySet<number>;
}): RankedForYou[] {
	const totalWeight =
		input.seeds.reduce((sum, seed) => sum + seed.weight, 0) || 1;
	const genreWeight = new Map<number, number>();
	for (const seed of input.seeds) {
		for (const genre of seed.genreIds) {
			genreWeight.set(genre, (genreWeight.get(genre) ?? 0) + seed.weight);
		}
	}

	const ranked: RankedForYou[] = [];
	for (const candidate of input.candidates) {
		if (input.ownedIds.has(candidate.igdbId)) continue;
		let similarScore = 0;
		const matches: ForYouSeed[] = [];
		for (const seed of input.seeds) {
			if (!input.similarBySeed.get(seed.igdbId)?.includes(candidate.igdbId))
				continue;
			similarScore += seed.weight;
			matches.push(seed);
		}
		matches.sort((a, b) => b.weight - a.weight);
		const because = matches[0];
		if (!because) continue;
		const genreAffinity = Math.max(
			0,
			...candidate.genreIds.map(
				(genre) => (genreWeight.get(genre) ?? 0) / totalWeight,
			),
		);
		ranked.push({
			...candidate,
			score: similarScore + GENRE_BONUS * genreAffinity,
			because: because.title,
			becauseIds: matches.map((seed) => seed.igdbId),
		});
	}
	return ranked.sort(
		(a, b) =>
			b.score - a.score || b.popularity - a.popularity || a.igdbId - b.igdbId,
	);
}

/** Stable per patron per calendar day, drawn from the top `DAILY_PICK_POOL`. */
export function dailyPickIndex(
	userId: string,
	dayKey: string,
	listLength: number,
): number {
	const pool = Math.min(listLength, DAILY_PICK_POOL);
	if (pool <= 1) return 0;
	let hash = 2166136261;
	for (const char of `${userId}:${dayKey}`) {
		hash ^= char.charCodeAt(0);
		hash = Math.imul(hash, 16777619);
	}
	return (hash >>> 0) % pool;
}

/** Today's pick first, then the rest in rank order — the hero shows the first, the rail the others. */
export function dailyPicksFirst<T>(picks: readonly T[], index: number): T[] {
	if (index <= 0 || index >= picks.length) return [...picks];
	return [picks[index] as T, ...picks.filter((_, i) => i !== index)];
}

/** IGDB `external_games` source id for Steam. */
const STEAM_EXTERNAL_SOURCE = 1;

/** Steam app id from IGDB `external_games`, so the hero can play Steam's own clips. */
export function steamAppIdFromExternalGames(
	entries:
		| readonly {
				category?: number | null;
				external_game_source?: number | null;
				uid?: string | null;
		  }[]
		| undefined,
): number | null {
	for (const entry of entries ?? []) {
		const source = entry.external_game_source ?? entry.category;
		if (source !== STEAM_EXTERNAL_SOURCE || !entry.uid) continue;
		const parsed = Number.parseInt(entry.uid, 10);
		if (Number.isInteger(parsed) && parsed > 0) return parsed;
	}
	return null;
}
