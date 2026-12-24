import { describe, expect, test } from "bun:test";

import { notificationView } from "./notification-view";

const actor = {
	handle: "jane",
	displayName: "Jane",
	image: null,
	avatarIsAnimated: false,
	planTier: null,
	staffRole: null,
};
const listing = { title: "Heat", posterPath: "/heat.jpg" };

describe("notificationView", () => {
	test("reads a like as a sentence about the film", () => {
		const view = notificationView({
			kind: "review.liked",
			title: "Jane liked your review",
			body: null,
			payload: { visual: { actor, listing } },
		});

		expect(view).toMatchObject({
			layout: "person",
			lead: "Jane",
			headline: "liked your review of",
			subject: "Heat",
			posterPath: "/heat.jpg",
		});
	});

	test("leads an approved quote with the line and where it is from", () => {
		const view = notificationView({
			kind: "quote.submission.approved",
			title: "Your quote was approved",
			body: "It is now live on the title Quotes tab.",
			payload: {
				seasonNumber: 2,
				episodeNumber: 3,
				visual: { listing, quote: "The action is the juice." },
			},
		});

		expect(view).toMatchObject({
			layout: "title",
			eyebrow: "Quote approved",
			headline: "“The action is the juice.”",
			detail: "Heat · S2 E3",
		});
	});

	test("shows why a quote was turned down", () => {
		const view = notificationView({
			kind: "quote.submission.rejected",
			title: "Your quote was not approved",
			body: "Already listed",
			payload: {
				staffNote: "Already listed",
				visual: { listing, quote: "Hi" },
			},
		});

		expect(view.detail).toBe("Already listed");
	});

	test("keeps the server's text for a sensitive recommendation", () => {
		const view = notificationView({
			kind: "recommendation.received",
			title: "Jane sent you a recommendation",
			body: null,
			payload: { sensitive: true, visual: { actor } },
		});

		expect(view).toMatchObject({
			layout: "person",
			headline: "Jane sent you a recommendation",
			posterPath: null,
		});
	});

	test("a sealed recommendation says who sent it and shows no poster", () => {
		const view = notificationView({
			kind: "recommendation.received",
			title: "Jane sent you a sealed recommendation",
			body: null,
			payload: { sealed: true, visual: { actor } },
		});

		expect(view).toMatchObject({
			layout: "person",
			lead: actor.displayName,
			headline: "sent you a sealed recommendation",
			posterPath: null,
			detail: null,
		});
	});

	test("leads a new album with its cover", () => {
		const view = notificationView({
			kind: "music_artist_release",
			title: "New album from mamerico",
			body: "minuscule",
			payload: { albumTitle: "minuscule", coverUrl: "https://x.test/front" },
		});

		expect(view).toMatchObject({
			layout: "title",
			coverUrl: "https://x.test/front",
			eyebrow: "New album from mamerico",
			headline: "minuscule",
			detail: null,
		});
	});

	test("keeps the server's text when nothing was added to the row", () => {
		const view = notificationView({
			kind: "review.liked",
			title: "Jane liked your review",
			body: null,
			payload: {},
		});

		expect(view.headline).toBe("Jane liked your review");
	});
});
