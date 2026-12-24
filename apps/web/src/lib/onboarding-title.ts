/** Shared shapes for the first-run setup at `/onboarding`. */

export type OnboardingKind = "movie" | "tv" | "game";

export type OnboardingStep =
	| "interests"
	| "import"
	| "rate"
	| "profile"
	| "verify"
	| "people"
	| "reveal";

/** One title from `GET /api/onboarding/deck`, or picked from search. */
export type OnboardingTitle = {
	kind: OnboardingKind;
	id: number;
	title: string;
	year: number | null;
	posterUrl: string;
	/** TMDb genre ids as text, or IGDB genre names. */
	genres: string[];
};

export type OnboardingDeck = {
	movies: OnboardingTitle[];
	shows: OnboardingTitle[];
	games: OnboardingTitle[];
};

/** What someone said about a title. `rating` is 0–10; `null` means not seen. */
export type OnboardingDecision = {
	title: OnboardingTitle;
	rating: number | null;
	liked: boolean;
};

export type OnboardingRating = OnboardingDecision & { rating: number };

export const ONBOARDING_KINDS: readonly OnboardingKind[] = [
	"movie",
	"tv",
	"game",
];

/** Enough scores for a taste line and people to compare with. */
export const ONBOARDING_MIN_RATED = 5;

export function onboardingTitleKey(title: {
	kind: OnboardingKind;
	id: number;
}): string {
	return `${title.kind}:${title.id}`;
}

export function isOnboardingRating(
	decision: OnboardingDecision,
): decision is OnboardingRating {
	return decision.rating != null && decision.rating > 0;
}
