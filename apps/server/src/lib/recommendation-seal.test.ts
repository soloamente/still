import { beforeEach, describe, expect, mock, test } from "bun:test";

const state = { rows: [] as { id: string; openedAt: Date | null }[], reads: 0 };

mock.module("@still/db", () => ({
	db: {
		select: () => ({
			from: () => ({
				where: async () => {
					state.reads += 1;
					return state.rows;
				},
			}),
		}),
	},
	titleRecommendation: { id: "id", openedAt: "opened_at" },
}));

const { withSealedRecommendations } = await import("./recommendation-seal");
const { buildRecommendationNotification } = await import(
	"./title-recommendation"
);

const sent = buildRecommendationNotification({
	recommendationId: "rec_1",
	senderUserId: "a",
	senderName: "Mia",
	mediaKind: "movie",
	tmdbId: 603,
	title: "The Matrix",
	posterPath: "/p.jpg",
	reasonCode: "hidden_gem",
	note: "red pill",
	sensitive: false,
});
const row = {
	id: "n1",
	kind: "recommendation.received",
	title: sent.title,
	body: sent.body,
	payload: { ...sent.payload, fromHandle: "mia" },
};

describe("withSealedRecommendations", () => {
	beforeEach(() => {
		state.rows = [{ id: "rec_1", openedAt: null }];
		state.reads = 0;
	});

	test("nothing in an unopened row gives the title away", async () => {
		const [sealed] = await withSealedRecommendations([row]);
		const text = JSON.stringify(sealed);
		for (const clue of ["Matrix", "603", "p.jpg", "red pill", "movie"]) {
			expect(text).not.toContain(clue);
		}
		expect(sealed?.title).toBe("Mia sent you a sealed recommendation");
		expect(sealed?.payload).toMatchObject({
			sealed: true,
			recommendationId: "rec_1",
			fromUserId: "a",
			fromHandle: "mia",
		});
	});

	test("an opened row shows everything again", async () => {
		state.rows = [{ id: "rec_1", openedAt: new Date() }];
		const [opened] = await withSealedRecommendations([row]);
		expect(opened).toMatchObject({
			title: sent.title,
			body: "“red pill”",
			payload: { sealed: false, movieId: 603, posterPath: "/p.jpg" },
		});
	});

	test("a row whose recommendation is gone stays sealed", async () => {
		state.rows = [];
		const [sealed] = await withSealedRecommendations([row]);
		expect(JSON.stringify(sealed)).not.toContain("Matrix");
	});

	test("older rows and other kinds are left alone, without a read", async () => {
		const older = { ...row, payload: { ...row.payload, sealed: undefined } };
		const follow = { ...row, kind: "follow.created" };
		expect(await withSealedRecommendations([older, follow])).toEqual([
			older,
			follow,
		]);
		expect(state.reads).toBe(0);
	});
});
