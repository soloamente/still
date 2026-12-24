import { describe, expect, test } from "bun:test";

import { notificationVisualRefs } from "./notification-visuals";

describe("notificationVisualRefs", () => {
	test("finds the person and the film behind a like", () => {
		expect(
			notificationVisualRefs({
				kind: "review.liked",
				payload: { fromUserId: "u1", movieId: 949, reviewId: "r1" },
			}),
		).toMatchObject({ actorId: "u1", movieId: 949, tvId: null, quoteId: null });
	});

	test("never points at the title of a sensitive recommendation", () => {
		expect(
			notificationVisualRefs({
				kind: "recommendation.received",
				payload: { fromUserId: "u1", movieId: 949, sensitive: true },
			}),
		).toMatchObject({ actorId: "u1", movieId: null, tvId: null });
	});

	test("reads favorite-people alerts by media kind", () => {
		expect(
			notificationVisualRefs({
				kind: "person_favorite_release",
				payload: { mediaKind: "tv", tmdbId: 1396 },
			}),
		).toMatchObject({ movieId: null, tvId: 1396 });
	});
});
