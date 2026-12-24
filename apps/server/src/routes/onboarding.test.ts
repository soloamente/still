import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Elysia } from "elysia";

const state = {
	profileRows: [{ defaultVisibility: "public" }] as {
		defaultVisibility: string;
	}[],
	saves: [] as { userId: string; visibility: string; items: unknown[] }[],
};

mock.module("@still/db", () => ({
	db: {
		select: () => ({
			from: () => ({
				where: () => ({ limit: async () => state.profileRows }),
			}),
		}),
	},
	profile: { userId: "user_id", defaultVisibility: "default_visibility" },
}));
mock.module("@still/auth", () => ({
	auth: {
		api: {
			getSession: async ({ headers }: { headers: Headers }) => {
				const id = headers.get("x-user-id");
				return id
					? {
							session: { id: `s-${id}` },
							user: { id, emailVerified: headers.get("x-verified") === "1" },
						}
					: null;
			},
		},
		handler: () => new Response("ok"),
	},
}));
mock.module("./games", () => ({ ensureGameCached: async () => true }));
mock.module("../lib/onboarding-deck", () => ({
	loadOnboardingDeck: async () => ({ movies: [], shows: [], games: [] }),
}));
mock.module("../lib/save-onboarding-taste", () => ({
	saveOnboardingTaste: async (input: (typeof state.saves)[number]) => {
		state.saves.push(input);
		return { saved: input.items.length, failed: 0, headline: "Hi" };
	},
}));

const { onboardingRoute } = await import("./onboarding");
const app = new Elysia().use(onboardingRoute);
const parasite = { kind: "movie", id: 496243, rating: 90, liked: true };

function save(
	body: unknown,
	{ userId, verified = true }: { userId?: string; verified?: boolean } = {},
) {
	return app.handle(
		new Request("http://localhost/api/onboarding/taste", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				...(userId ? { "x-user-id": userId } : {}),
				...(verified ? { "x-verified": "1" } : {}),
			},
			body: JSON.stringify(body),
		}),
	);
}

describe("onboarding routes", () => {
	const nodeEnv = process.env.NODE_ENV;
	beforeEach(() => {
		process.env.NODE_ENV = nodeEnv ?? "test";
		state.saves = [];
		state.profileRows = [{ defaultVisibility: "public" }];
	});

	test("both need a session", async () => {
		const deck = await app.handle(
			new Request("http://localhost/api/onboarding/deck"),
		);
		expect(deck.status).toBe(401);
		expect((await save({ items: [parasite] })).status).toBe(401);
		expect(state.saves).toHaveLength(0);
	});

	test("saves with the profile's default visibility", async () => {
		const res = await save({ items: [parasite] }, { userId: "u1" });
		expect(res.status).toBe(200);
		expect(state.saves[0]).toMatchObject({
			userId: "u1",
			visibility: "public",
			items: [parasite],
		});
	});

	test("asks for a verified email before public ratings", async () => {
		const res = await save(
			{ items: [parasite] },
			{ userId: "u2", verified: false },
		);
		expect(res.status).toBe(403);
		expect(state.saves).toHaveLength(0);
	});

	test("an unverified person with a private profile can still save", async () => {
		state.profileRows = [{ defaultVisibility: "private" }];
		const res = await save(
			{ items: [parasite] },
			{ userId: "u3", verified: false },
		);
		expect(res.status).toBe(200);
		expect(state.saves[0]?.visibility).toBe("private");
	});

	test("needs a saved profile", async () => {
		state.profileRows = [];
		expect((await save({ items: [parasite] }, { userId: "u4" })).status).toBe(
			400,
		);
	});

	test("rejects scores outside 0.1 to 10 and unknown kinds", async () => {
		for (const bad of [
			{ ...parasite, rating: 0 },
			{ ...parasite, rating: 101 },
			{ ...parasite, kind: "album" },
		]) {
			expect((await save({ items: [bad] }, { userId: "u5" })).status).toBe(422);
		}
		expect(state.saves).toHaveLength(0);
	});
});
