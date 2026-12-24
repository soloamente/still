import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Elysia } from "elysia";

const setWhere = mock(async () => {});
const set = mock((_values: Record<string, unknown>) => ({ where: setWhere }));
mock.module("@still/db", () => ({
	db: { update: () => ({ set }) },
	profile: { userId: "user_id" },
}));
mock.module("@still/auth", () => ({
	auth: {
		api: {
			getSession: async ({ headers }: { headers: Headers }) => {
				const id = headers.get("x-user-id");
				return id ? { session: { id: `s-${id}` }, user: { id } } : null;
			},
		},
		handler: () => new Response("ok"),
	},
}));

const { meTimeZoneRoute } = await import("./me-time-zone");
const app = new Elysia().use(meTimeZoneRoute);

function put(timeZone: string, userId?: string) {
	return app.handle(
		new Request("http://localhost/api/me/time-zone", {
			method: "PUT",
			headers: {
				"Content-Type": "application/json",
				...(userId ? { "x-user-id": userId } : {}),
			},
			body: JSON.stringify({ timeZone }),
		}),
	);
}

describe("PUT /api/me/time-zone", () => {
	beforeEach(() => {
		setWhere.mockClear();
		set.mockClear();
	});

	test("needs a session", async () => {
		expect((await put("Europe/Rome")).status).toBe(401);
		expect(setWhere).not.toHaveBeenCalled();
	});

	test("rejects an unknown zone", async () => {
		expect((await put("Mars/Base", "u1")).status).toBe(400);
		expect(setWhere).not.toHaveBeenCalled();
	});

	test("stores a known zone", async () => {
		expect((await put("Europe/Rome", "u1")).status).toBe(200);
		expect(set).toHaveBeenCalledWith({ timeZone: "Europe/Rome" });
		expect(setWhere).toHaveBeenCalledTimes(1);
	});
});
