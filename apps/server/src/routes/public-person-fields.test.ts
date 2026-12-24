import { describe, expect, mock, test } from "bun:test";
import {
	chatMember,
	chatMessage,
	chatThread,
	comment,
	type Database,
	follow,
	list,
	log,
	post,
	profile,
	review,
	runWithRequestDb,
} from "@still/db";
import { Column, getTableColumns, is, Table } from "drizzle-orm";
import { Elysia } from "elysia";

import { TASTE_SIGNATURE_VERSION } from "../lib/sense-taste-signature";

/**
 * Responses that carry another person must never include account fields.
 * The fake db below fills every column and returns only what a query selects,
 * so a whole `user` or `profile` row in a select fails these tests.
 */

const SECRET = "SECRET";
const BIRTH_DATE = "1991-02-03";
const AUTHOR_ID = "usr_author";
const VIEWER_ID = "usr_viewer";

mock.module("@still/auth", () => ({
	auth: {
		api: {
			getSession: async ({ headers }: { headers: Headers }) => {
				const id = headers.get("x-user-id");
				return id ? { session: { id: `ses_${id}` }, user: { id } } : null;
			},
		},
		handler: () => new Response("ok"),
	},
}));

const PUBLIC_VALUES: Record<string, Record<string, unknown>> = {
	user: { id: AUTHOR_ID, name: "Ada", image: null, role: "user" },
	profile: {
		userId: AUTHOR_ID,
		handle: "ada",
		displayName: "Ada",
		bio: "Watches everything twice.",
		pronouns: null,
		location: "Rome",
		website: null,
		bannerUrl: "banners/ada.png",
		accentColor: "#d9533f",
		birthDate: BIRTH_DATE,
		defaultVisibility: "public",
		subscriptionTier: "still",
		planOverride: SECRET,
		preferences: {
			avatarIsAnimated: true,
			bannerIsAnimated: true,
			bannerFrame: "cinema",
			profilePortraitGrayscaleUntilHover: false,
			catalogMonochromePeersOnHover: true,
			showAdultContent: SECRET,
			notifications: { email: SECRET },
			steam: { id: SECRET },
		},
		statsCache: { followers: 3, following: 4, logCount: 5, note: SECRET },
		tasteSignature: {
			version: TASTE_SIGNATURE_VERSION,
			archetype: "forming",
			headlineVisitor: "Still forming.",
		},
	},
	review: { id: "rev_1", userId: AUTHOR_ID, visibility: "public", body: "Hi" },
	log: { id: "log_1", userId: AUTHOR_ID, visibility: "public" },
	comment: { id: "com_1", userId: AUTHOR_ID },
	list: { id: "lst_1", userId: AUTHOR_ID },
	follow: { followerId: AUTHOR_ID, followingId: AUTHOR_ID },
	chat_member: { threadId: "thr_1", userId: AUTHOR_ID },
	chat_thread: { id: "thr_1" },
};

function tableName(table: Table): string {
	return (table as unknown as Record<symbol, string>)[
		Symbol.for("drizzle:Name")
	] as string;
}

function fallbackValue(column: Column): unknown {
	switch (column.dataType) {
		case "number":
			return 1;
		case "boolean":
			return false;
		case "date":
			return new Date("2026-01-01T00:00:00Z");
		case "json":
			return [];
		default:
			return SECRET;
	}
}

function fullRow(table: Table): Record<string, unknown> {
	const known = PUBLIC_VALUES[tableName(table)] ?? {};
	return Object.fromEntries(
		Object.entries(getTableColumns(table)).map(([key, column]) => [
			key,
			key in known ? known[key] : fallbackValue(column),
		]),
	);
}

function project(field: unknown): unknown {
	if (is(field, Table)) return fullRow(field);
	if (is(field, Column)) {
		const key = Object.entries(getTableColumns(field.table)).find(
			([, column]) => column.name === field.name,
		)?.[0];
		return key ? fullRow(field.table)[key] : null;
	}
	const isPlainObject =
		field !== null &&
		typeof field === "object" &&
		Object.getPrototypeOf(field) === Object.prototype;
	if (!isPlainObject) return 0;
	return Object.fromEntries(
		Object.entries(field).map(([key, value]) => [key, project(value)]),
	);
}

/** Resolves one projected row for `from(table)` when the test filled that table. */
function fakeSelect(fields: unknown, filled: ReadonlySet<Table>): unknown {
	let source: Table | null = null;
	const builder: unknown = new Proxy(
		{},
		{
			get(_target, method) {
				if (method === "then") {
					const isFilled = source !== null && filled.has(source);
					const rows = isFilled ? [project(fields ?? source)] : [];
					return (resolve: (value: unknown) => unknown) =>
						Promise.resolve(rows).then(resolve);
				}
				return (arg: unknown) => {
					if (method === "from" && is(arg, Table)) source = arg;
					return builder;
				};
			},
		},
	);
	return builder;
}

function fakeDb(tables: Table[]): Database {
	const filled = new Set(tables);
	return {
		select: (fields?: unknown) => fakeSelect(fields, filled),
		selectDistinct: (fields?: unknown) => fakeSelect(fields, filled),
		selectDistinctOn: (_on: unknown, fields?: unknown) =>
			fakeSelect(fields, filled),
		execute: async () => ({ rows: [] }),
	} as unknown as Database;
}

const { chatRoute } = await import("./chat");
const { commentsRoute } = await import("./comments");
const { feedRoute } = await import("./feed");
const { followsRoute } = await import("./follows");
const { logsRoute } = await import("./logs");
const { postsRoute } = await import("./posts");
const { profilesRoute } = await import("./profiles");
const { reviewsRoute } = await import("./reviews");

const app = new Elysia()
	.use(chatRoute)
	.use(commentsRoute)
	.use(feedRoute)
	.use(followsRoute)
	.use(logsRoute)
	.use(postsRoute)
	.use(profilesRoute)
	.use(reviewsRoute);

async function getBody(path: string, tables: Table[], viewerId?: string) {
	const response = await runWithRequestDb(fakeDb(tables), () =>
		app.handle(
			new Request(`http://localhost${path}`, {
				headers: viewerId ? { "x-user-id": viewerId } : {},
			}),
		),
	);
	const text = await response.text();
	expect({ status: response.status, text }).toMatchObject({ status: 200 });
	return JSON.parse(text);
}

const PERSON_KEYS = ["user", "profile", "authorUser", "authorProfile"];

/** Every person object in a response, wherever it is nested. */
function peopleIn(value: unknown): Record<string, unknown>[] {
	if (Array.isArray(value)) return value.flatMap(peopleIn);
	if (value === null || typeof value !== "object") return [];
	return Object.entries(value).flatMap(([key, child]) => [
		...(PERSON_KEYS.includes(key) && child && typeof child === "object"
			? [child as Record<string, unknown>]
			: []),
		...peopleIn(child),
	]);
}

describe("GET /api/profiles/:handle", () => {
	const PROFILE_PATH = "/api/profiles/ada";

	test("gives a visitor only the public profile fields", async () => {
		const body = await getBody(PROFILE_PATH, [profile]);

		expect(Object.keys(body.profile).sort()).toEqual([
			"accentColor",
			"bannerUrl",
			"bio",
			"diaryMetalTier",
			"displayName",
			"handle",
			"isPrivate",
			"location",
			"pinnedQuoteSaveIds",
			"planTier",
			"preferences",
			"pronouns",
			"staffRole",
			"tasteSignature",
			"website",
		]);
		expect(JSON.stringify(body)).not.toContain(SECRET);
		expect(JSON.stringify(body)).not.toContain(BIRTH_DATE);
	});

	test("gives a visitor only the preferences that style the profile", async () => {
		const body = await getBody(PROFILE_PATH, [profile]);

		expect(body.profile.preferences).toEqual({
			avatarIsAnimated: true,
			bannerIsAnimated: true,
			bannerFrame: "cinema",
			profilePortraitGrayscaleUntilHover: false,
		});
	});

	test("adds the owner's own poster hover preference, nothing private", async () => {
		const body = await getBody(PROFILE_PATH, [profile], AUTHOR_ID);

		expect(body.profile.preferences.catalogMonochromePeersOnHover).toBe(true);
		expect(JSON.stringify(body)).not.toContain(SECRET);
	});
});

describe("other responses that include a person", () => {
	const cases: [path: string, tables: Table[], viewerId?: string][] = [
		["/api/reviews/recent", [review]],
		["/api/reviews/viral", [review]],
		["/api/reviews/rev_1", [review]],
		["/api/logs/recent", [log]],
		["/api/feed/discover", [review, list]],
		["/api/feed", [review, log, list], VIEWER_ID],
		["/api/comments/of/review/rev_1", [comment, review]],
		[`/api/follows/of/${AUTHOR_ID}/followers`, [follow, profile]],
		[`/api/follows/of/${AUTHOR_ID}/following`, [follow, profile]],
		[`/api/posts/by-user/${AUTHOR_ID}`, [post]],
		["/api/chat/threads", [chatMember, chatThread], VIEWER_ID],
		["/api/chat/threads/thr_1/messages", [chatMember, chatMessage], VIEWER_ID],
	];

	test.each(cases)("%s has no account fields", async (path, tables, viewer) => {
		const people = peopleIn(await getBody(path, tables, viewer));

		expect(people.length).toBeGreaterThan(0);
		const keys = new Set(people.flatMap((person) => Object.keys(person)));
		const allowed = new Set([
			"id",
			"name",
			"image",
			"userId",
			"handle",
			"displayName",
			"avatarIsAnimated",
			"diaryMetalTier",
			"planTier",
			"staffRole",
		]);
		expect([...keys].filter((key) => !allowed.has(key))).toEqual([]);
	});
});
