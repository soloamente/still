import { describe, expect, test } from "bun:test";
import {
	buildMeSecurityRoute,
	type MeSecurityResponse,
	type MeSecurityStore,
} from "./me-security";

const ME = { id: "usr_me" };
const CURRENT_SESSION = "ses_current";
const now = new Date("2026-12-09T12:00:00Z");

const IPHONE_UA =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const WINDOWS_UA =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function makeStore(overrides: Partial<MeSecurityStore> = {}): MeSecurityStore {
	return {
		listSessions: async () => [
			{
				id: "ses_other",
				userAgent: IPHONE_UA,
				geoCity: "Milan",
				geoCountry: "IT",
				createdAt: now,
				updatedAt: new Date("2026-12-09T13:00:00Z"),
			},
			{
				id: CURRENT_SESSION,
				userAgent: WINDOWS_UA,
				geoCity: null,
				geoCountry: null,
				createdAt: now,
				updatedAt: now,
			},
		],
		listAccounts: async () => [{ providerId: "google", createdAt: now }],
		steamLinkedAt: async () => null,
		passkeyCount: async () => 0,
		deleteSession: async () => true,
		deleteOtherSessions: async () => 1,
		deleteSteamLink: async () => true,
		...overrides,
	};
}

const allowAll = () => ({ ok: true, remaining: 9, resetAt: 0 });

function makeApp(
	store: MeSecurityStore,
	signedIn = true,
	rateLimitHit: (key: string) => {
		ok: boolean;
		remaining: number;
		resetAt: number;
	} = allowAll,
) {
	return buildMeSecurityRoute({
		deriveAuth: () =>
			signedIn
				? { user: ME, session: { id: CURRENT_SESSION } }
				: { user: null, session: null },
		store,
		rateLimitHit,
		configuredProviders: () => ["google", "steam"],
	});
}

const req = (method: string, path: string) =>
	new Request(`http://localhost${path}`, { method });

describe("GET /api/me/security", () => {
	test("401 when signed out", async () => {
		const res = await makeApp(makeStore(), false).handle(
			req("GET", "/api/me/security"),
		);
		expect(res.status).toBe(401);
	});

	test("lists devices (current first) and sign-in methods", async () => {
		const res = await makeApp(makeStore()).handle(
			req("GET", "/api/me/security"),
		);
		expect(res.status).toBe(200);
		const body = (await res.json()) as MeSecurityResponse;
		expect(body.devices.map((d) => d.id)).toEqual([
			CURRENT_SESSION,
			"ses_other",
		]);
		expect(body.devices[0]).toMatchObject({
			current: true,
			kind: "laptop",
			label: "Chrome on Windows",
			city: null,
		});
		expect(body.devices[1]).toMatchObject({
			current: false,
			kind: "phone",
			label: "Safari on iPhone",
			city: "Milan",
			country: "IT",
			lastActiveAt: "2026-12-09T13:00:00.000Z",
		});
		expect(body.devices[0]).not.toHaveProperty("token");
		expect(body.methods.providers).toEqual([
			{ id: "google", linkedAt: now.toISOString(), canRemove: false },
			{ id: "steam", linkedAt: null, canRemove: false },
		]);
	});
});

describe("DELETE /api/me/security/devices/:id", () => {
	test("refuses to sign out the current device", async () => {
		const res = await makeApp(makeStore()).handle(
			req("DELETE", `/api/me/security/devices/${CURRENT_SESSION}`),
		);
		expect(res.status).toBe(400);
	});

	test("404 when the session isn't the caller's", async () => {
		const res = await makeApp(
			makeStore({ deleteSession: async () => false }),
		).handle(req("DELETE", "/api/me/security/devices/ses_someone_else"));
		expect(res.status).toBe(404);
	});

	test("signs out another device", async () => {
		let deleted = null as [string, string] | null;
		const store = makeStore({
			deleteSession: async (userId, id) => {
				deleted = [userId, id];
				return true;
			},
		});
		const res = await makeApp(store).handle(
			req("DELETE", "/api/me/security/devices/ses_other"),
		);
		expect(res.status).toBe(200);
		expect(deleted).toEqual([ME.id, "ses_other"]);
	});
});

describe("DELETE /api/me/security/devices", () => {
	test("signs out every other device", async () => {
		let args = null as [string, string] | null;
		const store = makeStore({
			deleteOtherSessions: async (userId, keep) => {
				args = [userId, keep];
				return 2;
			},
		});
		const res = await makeApp(store).handle(
			req("DELETE", "/api/me/security/devices"),
		);
		expect(await res.json()).toEqual({ ok: true, signedOut: 2 });
		expect(args).toEqual([ME.id, CURRENT_SESSION]);
	});
});

describe("DELETE /api/me/security/steam", () => {
	test("409 when Steam is the only way in", async () => {
		const store = makeStore({
			listAccounts: async () => [],
			steamLinkedAt: async () => now,
		});
		const res = await makeApp(store).handle(
			req("DELETE", "/api/me/security/steam"),
		);
		expect(res.status).toBe(409);
	});

	test("404 when Steam isn't linked", async () => {
		const res = await makeApp(makeStore()).handle(
			req("DELETE", "/api/me/security/steam"),
		);
		expect(res.status).toBe(404);
	});

	test("removes the link when another way in remains", async () => {
		let removedFor = null as string | null;
		const store = makeStore({
			steamLinkedAt: async () => now,
			deleteSteamLink: async (userId) => {
				removedFor = userId;
				return true;
			},
		});
		const res = await makeApp(store).handle(
			req("DELETE", "/api/me/security/steam"),
		);
		expect(res.status).toBe(200);
		expect(removedFor).toBe(ME.id);
	});
});

describe("rate limiting", () => {
	test("429 without touching the store when the limiter says no", async () => {
		const calls: string[] = [];
		const store = makeStore({
			deleteSession: async () => {
				calls.push("session");
				return true;
			},
			deleteOtherSessions: async () => {
				calls.push("others");
				return 0;
			},
			deleteSteamLink: async () => {
				calls.push("steam");
				return true;
			},
			steamLinkedAt: async () => now,
		});
		const keys: string[] = [];
		const app = makeApp(store, true, (key) => {
			keys.push(key);
			return { ok: false, remaining: 0, resetAt: 0 };
		});
		for (const path of [
			"/api/me/security/devices/ses_other",
			"/api/me/security/devices",
			"/api/me/security/steam",
		]) {
			const res = await app.handle(req("DELETE", path));
			expect(res.status).toBe(429);
		}
		expect(calls).toEqual([]);
		expect(keys).toEqual([
			`me-security:${ME.id}`,
			`me-security:${ME.id}`,
			`me-security:${ME.id}`,
		]);
	});

	test("401 when signed out on Steam disconnect", async () => {
		const res = await makeApp(makeStore(), false).handle(
			req("DELETE", "/api/me/security/steam"),
		);
		expect(res.status).toBe(401);
	});
});
