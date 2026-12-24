import { describe, expect, test } from "bun:test";

import { type CircleReaction, circleVerdict } from "./circle-verdict";

function person(
	name: string,
	over: Partial<CircleReaction> = {},
): CircleReaction {
	return {
		userId: name,
		handle: name.toLowerCase(),
		displayName: name,
		image: null,
		avatarIsAnimated: false,
		rating: null,
		liked: false,
		progress: "finished",
		...over,
	};
}

describe("circleVerdict", () => {
	test("says nothing when nobody logged it", () => {
		expect(circleVerdict([], "movie")).toBeNull();
	});

	test("words one person's score, using their first name", () => {
		const say = (rating: number) =>
			circleVerdict([person("Maya Lind", { rating })], "movie");

		expect(say(92)).toBe("Maya loved it");
		expect(say(70)).toBe("Maya liked it");
		expect(say(50)).toBe("Maya had mixed feelings");
		expect(say(20)).toBe("Maya didn’t like it");
	});

	test("counts a favorite as love whatever the score", () => {
		const reaction = person("Maya", { rating: 70, liked: true });

		expect(circleVerdict([reaction], "movie")).toBe("Maya loved it");
	});

	test("names people who agree", () => {
		const two = [person("Maya", { rating: 90 }), person("Leo", { rating: 85 })];

		expect(circleVerdict(two, "movie")).toBe("Maya and Leo loved it");
		expect(
			circleVerdict([...two, person("Ada", { rating: 81 })], "movie"),
		).toBe("Maya and 2 others loved it");
		expect(
			circleVerdict([...two, person("Ada", { rating: 70 })], "movie"),
		).toBe("Maya and 2 others liked it");
	});

	test("shows both sides when people disagree", () => {
		const split = [
			person("Maya", { rating: 90 }),
			person("Leo", { rating: 30 }),
		];

		expect(circleVerdict(split, "movie")).toBe(
			"Maya loved it, Leo didn’t like it",
		);
		expect(
			circleVerdict([...split, person("Ada", { rating: 80 })], "movie"),
		).toBe("2 of 3 you follow liked it");
	});

	test("falls back to what they did when nobody gave an opinion", () => {
		expect(circleVerdict([person("Maya")], "movie")).toBe("Maya watched it");
		expect(circleVerdict([person("Maya")], "game")).toBe("Maya played it");
		expect(
			circleVerdict([person("Maya", { progress: "started" })], "game"),
		).toBe("Maya is playing it");
		expect(circleVerdict([person("Maya", { progress: "started" })], "tv")).toBe(
			"Maya started it",
		);
		expect(
			circleVerdict([person("Maya", { progress: "dropped" })], "game"),
		).toBe("Maya dropped it");
	});

	test("ignores plain logs once someone has an opinion", () => {
		expect(
			circleVerdict([person("Maya", { rating: 90 }), person("Leo")], "movie"),
		).toBe("Maya loved it");
	});
});
