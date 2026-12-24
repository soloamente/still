import {
	isOnboardingRating,
	ONBOARDING_KINDS,
	type OnboardingDecision,
	type OnboardingDeck,
	type OnboardingKind,
	type OnboardingTitle,
	onboardingTitleKey,
} from "./onboarding-title";

/** How many places a title can move for matching taste perfectly. */
const TASTE_REACH = 10;
/** The middle of the 0–10 scale people actually use. */
const NEUTRAL_RATING = 6;
const RATING_SPAN = 4;

const DRAMA = "18";
/** Drama is on almost everything, so it says little about anyone. */
const DRAMA_WEIGHT = 0.5;

function titlesOfKind(
	deck: OnboardingDeck,
	kind: OnboardingKind,
): readonly OnboardingTitle[] {
	if (kind === "movie") return deck.movies;
	return kind === "tv" ? deck.shows : deck.games;
}

function interleaveByKind(
	titles: readonly OnboardingTitle[],
): OnboardingTitle[] {
	const lanes = ONBOARDING_KINDS.map((kind) =>
		titles.filter((title) => title.kind === kind),
	);
	const longest = Math.max(0, ...lanes.map((lane) => lane.length));
	return Array.from({ length: longest }, (_, row) =>
		lanes.flatMap((lane) => lane[row] ?? []),
	).flat();
}

/** First order of the deck: the chosen kinds taking turns, best known first. */
export function buildOnboardingQueue(
	deck: OnboardingDeck,
	kinds: readonly OnboardingKind[],
	decisions: readonly OnboardingDecision[],
): OnboardingTitle[] {
	const decided = new Set(decisions.map((d) => onboardingTitleKey(d.title)));
	return interleaveByKind(
		ONBOARDING_KINDS.filter((kind) => kinds.includes(kind))
			.flatMap((kind) => titlesOfKind(deck, kind))
			.filter((title) => !decided.has(onboardingTitleKey(title))),
	);
}

/** Average feeling per genre, from -1 (disliked) to 1 (loved). */
function genreAffinity(
	decisions: readonly OnboardingDecision[],
): Map<string, number> {
	const totals = new Map<string, { sum: number; count: number }>();
	for (const decision of decisions.filter(isOnboardingRating)) {
		const feeling = Math.max(
			-1,
			Math.min(1, (decision.rating - NEUTRAL_RATING) / RATING_SPAN),
		);
		for (const genre of decision.title.genres) {
			const seen = totals.get(genre) ?? { sum: 0, count: 0 };
			totals.set(genre, { sum: seen.sum + feeling, count: seen.count + 1 });
		}
	}
	return new Map(
		[...totals].map(([genre, { sum, count }]) => [genre, sum / count]),
	);
}

function titleAffinity(
	title: OnboardingTitle,
	affinity: ReadonlyMap<string, number>,
): number {
	const known = title.genres.flatMap((genre) => affinity.get(genre) ?? []);
	if (known.length === 0) return 0;
	return known.reduce((sum, value) => sum + value, 0) / known.length;
}

/**
 * Moves titles that fit the scores so far closer to the top. The first `pinned`
 * stay put: they are already on screen.
 */
export function reorderOnboardingQueue(
	queue: readonly OnboardingTitle[],
	decisions: readonly OnboardingDecision[],
	pinnedKeys: ReadonlySet<string>,
): OnboardingTitle[] {
	const affinity = genreAffinity(decisions);
	const isPinned = (title: OnboardingTitle) =>
		pinnedKeys.has(onboardingTitleKey(title));
	const ranked = queue
		.map((title, index) => ({
			title,
			place: index - titleAffinity(title, affinity) * TASTE_REACH,
		}))
		.filter(({ title }) => !isPinned(title))
		.sort((a, b) => a.place - b.place)
		.map(({ title }) => title);
	return [...queue.filter(isPinned), ...interleaveByKind(ranked)];
}

/** Titles of one kind, or all of them. */
export function filterOnboardingQueue(
	queue: readonly OnboardingTitle[],
	kind: OnboardingKind | "all",
): OnboardingTitle[] {
	return queue.filter((title) => kind === "all" || title.kind === kind);
}

/** Puts one title on top, once. */
export function bringToFront(
	queue: readonly OnboardingTitle[],
	title: OnboardingTitle,
): OnboardingTitle[] {
	const key = onboardingTitleKey(title);
	return [title, ...queue.filter((entry) => onboardingTitleKey(entry) !== key)];
}

/** Records an answer. Answering again replaces the first one and moves it last. */
export function recordDecision(
	decisions: readonly OnboardingDecision[],
	decision: OnboardingDecision,
): OnboardingDecision[] {
	const key = onboardingTitleKey(decision.title);
	return [
		...decisions.filter((entry) => onboardingTitleKey(entry.title) !== key),
		decision,
	];
}

/** The answer Back returns to: the last one that isn't on the deck again. */
export function lastDecisionOffDeck(
	decisions: readonly OnboardingDecision[],
	queue: readonly OnboardingTitle[],
): OnboardingDecision | null {
	const onDeck = new Set(queue.map(onboardingTitleKey));
	return (
		decisions.findLast(
			(entry) => !onDeck.has(onboardingTitleKey(entry.title)),
		) ?? null
	);
}

/** Exact titles first, then ones that start with the search, then the rest. */
export function rankByTitleMatch(
	titles: readonly OnboardingTitle[],
	query: string,
): OnboardingTitle[] {
	const wanted = query.trim().toLowerCase();
	const rank = ({ title }: OnboardingTitle) => {
		const name = title.toLowerCase();
		if (name === wanted) return 0;
		return name.startsWith(wanted) ? 1 : 2;
	};
	return titles.toSorted((a, b) => rank(a) - rank(b));
}

const TMDB_GENRE_WORDS: Record<string, string> = {
	"12": "adventure",
	"14": "fantasy",
	"16": "animation",
	"18": "drama",
	"27": "horror",
	"28": "action",
	"35": "comedy",
	"36": "history",
	"37": "westerns",
	"53": "thrillers",
	"80": "crime",
	"99": "documentaries",
	"878": "science fiction",
	"9648": "mystery",
	"10402": "music",
	"10749": "romance",
	"10751": "family films",
	"10752": "war stories",
	"10759": "adventure",
	"10765": "fantasy",
};

const GAME_GENRE_WORDS: Record<string, string> = {
	"Role-playing (RPG)": "role-playing",
	"Hack and slash/Beat 'em up": "hack and slash",
	"Real Time Strategy (RTS)": "strategy",
	"Turn-based strategy (TBS)": "strategy",
	Platform: "platformers",
	Puzzle: "puzzles",
	Shooter: "shooters",
	Simulator: "simulators",
};

function genreWord(genre: string): string | null {
	if (/^\d+$/.test(genre)) return TMDB_GENRE_WORDS[genre] ?? null;
	return GAME_GENRE_WORDS[genre] ?? genre.toLowerCase();
}

/** The one or two genres someone scores best, in words. Needs a few scores. */
export function onboardingTasteWords(
	decisions: readonly OnboardingDecision[],
	minRated = 3,
): string | null {
	const rated = decisions.filter(isOnboardingRating);
	if (rated.length < minRated) return null;
	const byWord = new Map<string, number>();
	for (const { title, rating } of rated) {
		const words = new Map<string, number>();
		for (const genre of title.genres) {
			const word = genreWord(genre);
			if (word) words.set(word, genre === DRAMA ? DRAMA_WEIGHT : 1);
		}
		for (const [word, weight] of words) {
			byWord.set(
				word,
				(byWord.get(word) ?? 0) + (rating - NEUTRAL_RATING) * weight,
			);
		}
	}
	const top = [...byWord]
		.filter(([, score]) => score > 0)
		.sort((a, b) => b[1] - a[1])
		.slice(0, 2)
		.map(([word]) => word);
	return top.length > 0 ? top.join(" and ") : null;
}

/** Favorites first, then the best scores. */
export function topOnboardingRatings(
	decisions: readonly OnboardingDecision[],
	count: number,
): OnboardingTitle[] {
	return decisions
		.filter(isOnboardingRating)
		.sort((a, b) => Number(b.liked) - Number(a.liked) || b.rating - a.rating)
		.slice(0, count)
		.map((decision) => decision.title);
}
