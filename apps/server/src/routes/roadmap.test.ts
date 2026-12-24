import { beforeAll, describe, expect, mock, test } from "bun:test";
import { roles } from "@still/auth/permissions";
import {
	profile,
	roadmapItem,
	roadmapSuggestion,
	roadmapVote,
	setDbConnectionString,
	staffAuditLog,
	db as testDb,
	user,
} from "@still/db";
import { eq } from "drizzle-orm";
import { Elysia } from "elysia";

/**
 * Runs the real routes and SQL against a throwaway Postgres:
 *   ROADMAP_TEST_DATABASE_URL=postgres://… bun test src/routes/roadmap.test.ts
 * It writes rows, so it only accepts a local database and skips without one.
 */
const url = process.env.ROADMAP_TEST_DATABASE_URL ?? "";
const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
if (isLocal) setDbConnectionString(url);

mock.module("@still/auth", () => ({
	auth: {
		api: {
			getSession: async ({ headers }: { headers: Headers }) => {
				const id = headers.get("x-user-id");
				if (!id) return null;
				return {
					session: { id: `session-${id}` },
					user: { id, role: headers.get("x-user-role") ?? "user" },
				};
			},
			// The real role definitions, so this checks the shipped matrix.
			userHasPermission: async ({
				body,
			}: {
				body: { role: keyof typeof roles; permissions: never };
			}) => {
				// Each role has its own `authorize` type; one shared shape is enough here.
				const role: { authorize: (wanted: never) => { success: boolean } } =
					roles[body.role];
				return { success: role.authorize(body.permissions).success };
			},
		},
	},
}));

// Bun loads `.env`, so without these the tests would write to the shared Redis.
mock.module("../lib/realtime-redis", () => ({
	getRealtimeRedis: () => null,
	isRealtimePublishEnabled: () => false,
	realtimeStreamKey: (roomId: string) => roomId,
}));
mock.module("../lib/realtime-publish", () => ({
	publishRealtimeEvent: async () => {},
	isRealtimePublishEnabled: () => false,
	isRealtimeWorkerPublishEnabled: () => false,
}));

const { roadmapRoute } = await import("./roadmap");
const { staffRoadmapRoute } = await import("./staff-roadmap");
// The real app answers every thrown error itself, so the test app does too.
const app = new Elysia()
	.use(roadmapRoute)
	.use(staffRoadmapRoute)
	.onError(({ set }) => {
		set.status = 500;
		return { error: "hidden by the app" };
	});

const run = Date.now().toString(36);
const uid = (name: string) => `rmtest-${run}-${name}`;

async function call(
	path: string,
	init: { method?: string; as?: string; role?: string; body?: unknown } = {},
) {
	const res = await app.handle(
		new Request(`http://localhost${path}`, {
			method: init.method ?? (init.body === undefined ? "GET" : "POST"),
			headers: {
				...(init.as ? { "x-user-id": init.as } : {}),
				...(init.role ? { "x-user-role": init.role } : {}),
				...(init.body === undefined
					? {}
					: { "Content-Type": "application/json" }),
			},
			body: init.body === undefined ? undefined : JSON.stringify(init.body),
		}),
	);
	const text = await res.text();
	let json: unknown = text;
	try {
		json = JSON.parse(text);
	} catch {}
	// biome-ignore lint/suspicious/noExplicitAny: test helper over many shapes.
	return { status: res.status, text, json: json as any };
}

const staff = { as: uid("owner"), role: "owner" };
const feature = (over: object = {}) => ({
	title: "Test feature",
	summary: "Summary",
	status: "planned",
	startPeriod: "2027-early",
	isPublished: true,
	...over,
});

async function addFeature(over: object = {}): Promise<string> {
	const res = await call("/api/staff/roadmap/items", {
		...staff,
		body: feature(over),
	});
	expect(res.status).toBe(200);
	return res.json.id;
}

const vote = (id: string, as: string | undefined, voted = true) =>
	call(`/api/roadmap/items/${id}/vote`, { as, body: { voted } });

async function suggest(as: string, title: string): Promise<string> {
	const res = await call("/api/roadmap/suggestions", { as, body: { title } });
	expect(res.status).toBe(200);
	const [row] = await testDb
		.select({ id: roadmapSuggestion.id })
		.from(roadmapSuggestion)
		.where(eq(roadmapSuggestion.title, title));
	return row?.id ?? "";
}

describe.skipIf(!isLocal)("roadmap", () => {
	beforeAll(async () => {
		const names = ["owner", "ana", "ben", "cy", "dee", "eve", "fay"];
		await testDb.insert(user).values(
			names.map((name) => ({
				id: uid(name),
				name,
				email: `${uid(name)}@example.test`,
			})),
		);
		await testDb.insert(profile).values(
			names.map((name) => ({
				userId: uid(name),
				handle: uid(name).replaceAll("-", "_"),
				displayName: `Secret ${name}`,
			})),
		);
	});

	test("one vote per person, and it can be taken back", async () => {
		const id = await addFeature();
		await Promise.all([
			vote(id, uid("ana")),
			vote(id, uid("ana")),
			vote(id, uid("ana")),
		]);
		expect((await vote(id, uid("ben"))).json).toEqual({
			voted: true,
			votes: 2,
		});
		expect(
			(await call("/api/roadmap/me", { as: uid("ana") })).json.votes[id],
		).toBe(2);
		expect((await vote(id, uid("ana"), false)).json).toEqual({
			voted: false,
			votes: 1,
		});
		expect((await vote(id, uid("ana"), false)).json.votes).toBe(1);
	});

	test("guests can read but not vote or suggest", async () => {
		const id = await addFeature();
		expect((await call("/api/roadmap")).status).toBe(200);
		expect((await vote(id, undefined)).status).toBe(401);
		expect((await call("/api/roadmap/me")).status).toBe(401);
		expect(
			(await call("/api/roadmap/suggestions", { body: { title: "Hello" } }))
				.status,
		).toBe(401);
	});

	test("votes close when work starts, and the count stays", async () => {
		const id = await addFeature();
		await vote(id, uid("ana"));
		await call(`/api/staff/roadmap/items/${id}`, {
			...staff,
			method: "PATCH",
			body: feature({ status: "in_progress" }),
		});
		expect((await vote(id, uid("ben"))).status).toBe(409);
		expect((await vote(id, uid("ana"), false)).status).toBe(409);
		const { json } = await call("/api/roadmap");
		expect(json.items.find((row: { id: string }) => row.id === id).votes).toBe(
			1,
		);
	});

	test("the public never gets drafts, private notes, suggestions or voters", async () => {
		const id = await addFeature({ staffNote: "PRIVATE-NOTE" });
		const draft = await addFeature({
			title: "HIDDEN-DRAFT",
			isPublished: false,
		});
		await vote(id, uid("cy"));
		await suggest(uid("cy"), `HIDDEN-IDEA ${run}`);
		expect((await vote(draft, uid("cy"))).status).toBe(404);
		const { text, json } = await call("/api/roadmap");
		for (const secret of [
			"PRIVATE-NOTE",
			"HIDDEN-DRAFT",
			"HIDDEN-IDEA",
			uid("cy"),
			"Secret",
		]) {
			expect(text).not.toContain(secret);
		}
		expect(Object.keys(json.items[0]).sort()).toEqual(
			[
				"area",
				"details",
				"endPeriod",
				"id",
				"mergedIds",
				"releasedMonth",
				"startPeriod",
				"status",
				"summary",
				"title",
				"votes",
			].sort(),
		);
	});

	test("only owner and admin reach the staff routes", async () => {
		const id = await addFeature();
		const routes = [
			["/api/staff/roadmap/items", undefined, undefined],
			["/api/staff/roadmap/items", feature(), undefined],
			[`/api/staff/roadmap/items/${id}`, feature(), "PATCH"],
			[`/api/staff/roadmap/items/${id}`, undefined, "DELETE"],
			[`/api/staff/roadmap/items/${id}/merge`, { intoId: "x" }, undefined],
			["/api/staff/roadmap/suggestions", undefined, undefined],
			["/api/staff/roadmap/suggestions/x/add", feature(), undefined],
			["/api/staff/roadmap/suggestions/x/merge", { itemId: id }, undefined],
			["/api/staff/roadmap/suggestions/x/decline", {}, undefined],
		] as const;
		for (const [path, body, method] of routes) {
			expect((await call(path, { body, method })).status).toBe(401);
			for (const role of ["user", "support", "moderator"]) {
				const res = await call(path, { as: uid("ana"), role, body, method });
				expect(res.status).toBe(403);
			}
		}
		expect(
			(
				await call("/api/staff/roadmap/items", {
					as: uid("ben"),
					role: "admin",
				})
			).status,
		).toBe(200);
	});

	test("bad feature input comes back as a readable 400", async () => {
		const res = await call("/api/staff/roadmap/items", {
			...staff,
			body: feature({ startPeriod: "2027-late", endPeriod: "2027-early" }),
		});
		expect(res.status).toBe(400);
		expect(res.text).toContain("before the start");
	});

	test("merging features counts a double voter once and keeps old links", async () => {
		const [from, into] = [await addFeature(), await addFeature()];
		await vote(from, uid("ana"));
		await vote(from, uid("ben"));
		await vote(into, uid("ana"));
		const res = await call(`/api/staff/roadmap/items/${from}/merge`, {
			...staff,
			body: { intoId: into },
		});
		expect(res.json).toEqual({ votes: 2 });
		const { json } = await call("/api/roadmap");
		const ids = json.items.map((row: { id: string }) => row.id);
		expect(ids).not.toContain(from);
		expect(
			json.items.find((row: { id: string }) => row.id === into).mergedIds,
		).toEqual([from]);
	});

	test("a feature with votes can't be deleted, a clean draft can", async () => {
		const live = await addFeature();
		const draft = await addFeature({ isPublished: false });
		const del = (id: string) =>
			call(`/api/staff/roadmap/items/${id}`, { ...staff, method: "DELETE" });
		expect((await del(live)).status).toBe(409);
		expect((await del(draft)).status).toBe(200);
		expect((await del(draft)).status).toBe(404);
	});

	test("adding a suggestion publishes it with one vote, once", async () => {
		const id = await suggest(uid("dee"), `Idea to add ${run}`);
		const add = () =>
			call(`/api/staff/roadmap/suggestions/${id}/add`, {
				...staff,
				body: feature({ title: `Reworded idea ${run}` }),
			});
		const results = await Promise.all([add(), add()]);
		expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
		const { json } = await call("/api/roadmap");
		const added = json.items.filter(
			(row: { title: string }) => row.title === `Reworded idea ${run}`,
		);
		expect(added).toHaveLength(1);
		expect(added[0].votes).toBe(1);
	});

	test("merging a suggestion adds a vote only while voting is open", async () => {
		const open = await addFeature();
		const closed = await addFeature({ status: "in_progress" });
		await vote(open, uid("eve"));
		for (const [target, votes] of [
			[open, 1],
			[closed, 0],
		] as const) {
			const id = await suggest(uid("eve"), `Merge ${votes} ${run}`);
			await call(`/api/staff/roadmap/suggestions/${id}/merge`, {
				...staff,
				body: { itemId: target },
			});
			const rows = await testDb
				.select()
				.from(roadmapVote)
				.where(eq(roadmapVote.itemId, target));
			expect(rows).toHaveLength(votes);
		}
	});

	test("the fourth suggestion in a day is refused", async () => {
		for (const n of [1, 2, 3]) await suggest(uid("fay"), `Idea ${n} ${run}`);
		const res = await call("/api/roadmap/suggestions", {
			as: uid("fay"),
			body: { title: `Idea 4 ${run}` },
		});
		expect(res.status).toBe(429);
	});

	test("the 31st vote change in a minute is refused", async () => {
		const id = await addFeature();
		const statuses: number[] = [];
		for (let n = 0; n < 31; n += 1) {
			statuses.push((await vote(id, uid("fay"), n % 2 === 0)).status);
		}
		expect(statuses.slice(0, 30).every((code) => code === 200)).toBe(true);
		expect(statuses[30]).toBe(429);
	});

	test("staff changes are written to the audit log", async () => {
		const id = await addFeature();
		const rows = await testDb
			.select()
			.from(staffAuditLog)
			.where(eq(staffAuditLog.targetId, id));
		expect(rows.map((row) => row.action)).toEqual(["roadmap.create"]);
	});

	test("deleting an account removes its votes", async () => {
		const id = await addFeature();
		await vote(id, uid("ben"));
		await testDb.delete(user).where(eq(user.id, uid("ben")));
		const rows = await testDb
			.select()
			.from(roadmapVote)
			.where(eq(roadmapVote.itemId, id));
		expect(rows).toHaveLength(0);
		expect(
			await testDb.select().from(roadmapItem).where(eq(roadmapItem.id, id)),
		).toHaveLength(1);
	});
});
