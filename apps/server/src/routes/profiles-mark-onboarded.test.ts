import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Elysia } from "elysia";

const state = { isVerified: false, checked: [] as string[] };

mock.module("../lib/user-email-verified", () => ({
	isUserEmailVerified: async (userId: string) => {
		state.checked.push(userId);
		return state.isVerified;
	},
}));
mock.module("@still/auth", () => ({
	auth: {
		api: {
			// The session claims a confirmed email; the database decides.
			getSession: async ({ headers }: { headers: Headers }) => {
				const id = headers.get("x-user-id");
				return id
					? { session: { id: `s-${id}` }, user: { id, emailVerified: true } }
					: null;
			},
		},
		handler: () => new Response("ok"),
	},
}));

const { profilesRoute } = await import("./profiles");
const app = new Elysia().use(profilesRoute);

function finish(userId: string) {
	return app.handle(
		new Request("http://localhost/api/profiles/me", {
			method: "PATCH",
			headers: { "Content-Type": "application/json", "x-user-id": userId },
			body: JSON.stringify({ markOnboarded: true }),
		}),
	);
}

describe("finishing setup", () => {
	const nodeEnv = process.env.NODE_ENV;
	beforeEach(() => {
		process.env.NODE_ENV = nodeEnv;
		state.checked = [];
	});

	test("is refused until the email is confirmed", async () => {
		const res = await finish("u1");
		expect(res.status).toBe(403);
		expect(await res.json()).toMatchObject({
			code: "EMAIL_VERIFICATION_REQUIRED",
		});
		expect(state.checked).toEqual(["u1"]);
	});

	test("is refused in development too", async () => {
		process.env.NODE_ENV = "development";
		expect((await finish("u2")).status).toBe(403);
	});
});
