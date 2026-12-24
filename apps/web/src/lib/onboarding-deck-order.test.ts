import { describe, expect, test } from "bun:test";

import {
	bringToFront,
	buildOnboardingQueue,
	lastDecisionOffDeck,
	onboardingTasteWords,
	rankByTitleMatch,
	recordDecision,
	reorderOnboardingQueue,
	topOnboardingRatings,
} from "@/lib/onboarding-deck-order";
import type {
	OnboardingDecision,
	OnboardingKind,
	OnboardingTitle,
} from "@/lib/onboarding-title";

function title(
	kind: OnboardingKind,
	id: number,
	genres: string[] = [],
): OnboardingTitle {
	return {
		kind,
		id,
		title: `${kind} ${id}`,
		year: 2000,
		posterUrl: "p",
		genres,
	};
}
function rate(
	t: OnboardingTitle,
	rating: number | null,
	liked = false,
): OnboardingDecision {
	return { title: t, rating, liked };
}
const keys = (titles: OnboardingTitle[]) =>
	titles.map((t) => `${t.kind}${t.id}`);

const deck = {
	movies: [title("movie", 1), title("movie", 2), title("movie", 3)],
	shows: [title("tv", 1)],
	games: [title("game", 1), title("game", 2)],
};

describe("buildOnboardingQueue", () => {
	test("takes turns between the chosen kinds", () => {
		expect(keys(buildOnboardingQueue(deck, ["game", "movie"], []))).toEqual([
			"movie1",
			"game1",
			"movie2",
			"game2",
			"movie3",
		]);
	});

	test("leaves out titles already scored or skipped", () => {
		const done = [rate(title("movie", 1), 8), rate(title("movie", 2), null)];
		expect(keys(buildOnboardingQueue(deck, ["movie"], done))).toEqual([
			"movie3",
		]);
	});
});

describe("reorderOnboardingQueue", () => {
	const horror = title("movie", 10, ["27"]);
	const comedy = title("movie", 11, ["35"]);
	const other = title("movie", 12, ["99"]);

	test("brings liked genres forward and pushes disliked ones back", () => {
		const decisions = [
			rate(title("movie", 1, ["35"]), 9),
			rate(title("movie", 2, ["27"]), 2),
		];
		expect(
			keys(
				reorderOnboardingQueue([horror, other, comedy], decisions, new Set()),
			),
		).toEqual(["movie11", "movie12", "movie10"]);
	});

	test("never moves a card that is on screen", () => {
		const decisions = [rate(title("movie", 1, ["35"]), 10)];
		expect(
			keys(
				reorderOnboardingQueue(
					[horror, other, comedy],
					decisions,
					new Set(["movie:10"]),
				),
			),
		).toEqual(["movie10", "movie11", "movie12"]);
	});

	test("titles not seen say nothing about taste", () => {
		const decisions = [rate(title("movie", 1, ["35"]), null)];
		expect(
			keys(
				reorderOnboardingQueue([horror, other, comedy], decisions, new Set()),
			),
		).toEqual(["movie10", "movie12", "movie11"]);
	});
});

describe("onboardingTasteWords", () => {
	test("waits for three scores", () => {
		expect(
			onboardingTasteWords([rate(title("movie", 1, ["80"]), 9)]),
		).toBeNull();
	});

	test("names the best scored genres, with drama counting for less", () => {
		expect(
			onboardingTasteWords([
				rate(title("movie", 1, ["80", "18"]), 9),
				rate(title("movie", 2, ["80", "18"]), 9),
				rate(title("game", 3, ["Puzzle"]), 8),
			]),
		).toBe("crime and drama");
	});

	test("stays quiet when nothing was liked", () => {
		expect(
			onboardingTasteWords(
				[1, 2, 3].map((id) => rate(title("tv", id, ["35"]), 3)),
			),
		).toBeNull();
	});
});

describe("topOnboardingRatings", () => {
	test("favorites come before higher scores", () => {
		expect(
			keys(
				topOnboardingRatings(
					[
						rate(title("movie", 1), 10),
						rate(title("movie", 2), 7, true),
						rate(title("movie", 3), null),
					],
					4,
				),
			),
		).toEqual(["movie2", "movie1"]);
	});
});

describe("going back", () => {
	const [first, second] = [title("movie", 1), title("movie", 2)];

	test("returns to the last answer, then the one before it", () => {
		const decisions = [rate(first, 8), rate(second, null)];
		expect(lastDecisionOffDeck(decisions, [])?.title).toBe(second);
		expect(lastDecisionOffDeck(decisions, [second])?.title).toBe(first);
		expect(lastDecisionOffDeck(decisions, [first, second])).toBeNull();
	});

	test("answering again replaces the old score", () => {
		expect(
			recordDecision([rate(first, 8), rate(second, 7)], rate(first, 3)),
		).toEqual([rate(second, 7), rate(first, 3)]);
	});

	test("a title is never on the deck twice", () => {
		expect(keys(bringToFront([first, second], second))).toEqual([
			"movie2",
			"movie1",
		]);
	});
});

describe("rankByTitleMatch", () => {
	test("exact titles lead, then ones that start with the search", () => {
		const named = ["Escape Plan 2: Hades", "Hades II", "Hades"].map(
			(name, id) => ({ ...title("movie", id + 1), title: name }),
		);
		expect(rankByTitleMatch(named, " hades").map((t) => t.title)).toEqual([
			"Hades",
			"Hades II",
			"Escape Plan 2: Hades",
		]);
	});
});
