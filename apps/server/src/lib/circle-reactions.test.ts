import { describe, expect, test } from "bun:test";

import {
	buildCircleReactions,
	type CircleReactionRow,
} from "./circle-reactions";

function row(over: Partial<CircleReactionRow>): CircleReactionRow {
	return {
		userId: "u1",
		rating: null,
		liked: false,
		gameStatus: null,
		logScope: "show",
		seasonNumber: null,
		name: "Mara",
		image: null,
		handle: "mara",
		displayName: "Mara",
		preferences: null,
		...over,
	};
}

describe("buildCircleReactions", () => {
	test("keeps an earlier score when the newest log has none", () => {
		const [reaction] = buildCircleReactions(
			[row({}), row({ rating: 85 })],
			"movie",
			"me",
		);

		expect(reaction?.rating).toBe(85);
	});

	test("includes patrons who logged without a score, after those who scored", () => {
		const reactions = buildCircleReactions(
			[
				row({ userId: "u1", handle: "a" }),
				row({ userId: "u2", handle: "b", rating: 40 }),
				row({ userId: "u3", handle: "c", liked: true }),
				row({ userId: "u4", handle: "d", rating: 90 }),
			],
			"movie",
			"me",
		);

		expect(reactions.map((r) => r.handle)).toEqual(["d", "b", "c", "a"]);
	});

	test("leaves out the viewer and patrons without a handle", () => {
		const reactions = buildCircleReactions(
			[row({ userId: "me" }), row({ userId: "u2", handle: null })],
			"movie",
			"me",
		);

		expect(reactions).toEqual([]);
	});

	test("reads progress from the newest game status and from TV log scope", () => {
		const game = buildCircleReactions(
			[row({ gameStatus: "dropped" }), row({ gameStatus: "playing" })],
			"game",
			"me",
		);
		const episodesOnly = buildCircleReactions(
			[row({ logScope: "episode", seasonNumber: 1, rating: 80 })],
			"tv",
			"me",
		);

		expect(game[0]?.progress).toBe("dropped");
		expect(episodesOnly[0]?.progress).toBe("started");
		expect(episodesOnly[0]?.rating).toBe(80);
	});
});
