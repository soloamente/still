import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Elysia } from "elysia";

import {
	listItemKindFromAddBody,
	resolveListKindOnCreate,
	validateListItemForKind,
} from "../lib/list-kind-route";

type TestList = {
	id: string;
	userId: string;
	kind: "movies" | "games";
	isPublic: boolean;
	isCollaborative: boolean;
	systemKind: string | null;
	itemsCount: number;
};

type TestListItem = {
	id: string;
	listId: string;
	position: number;
	addedAt: Date;
	movieId: number | null;
	tvId: number | null;
	gameId: number | null;
};

const LIST_SYSTEM_KIND_FAVORITES = "favorites";

const state: {
	list: TestList | null;
	createdKind: "movies" | "games" | null;
	items: TestListItem[];
	lastInsertRejected: boolean;
} = {
	list: null,
	createdKind: null,
	items: [],
	lastInsertRejected: false,
};

const listTable = { __table: "list" };
const listItemTable = { __table: "listItem" };
const movieTable = { __table: "movie" };
const tvTable = { __table: "tv" };
const gameTable = { __table: "game", igdbId: "igdbId" };
const reactionTable = { __table: "reaction" };
const eventLogTable = { __table: "eventLog" };
const profileTable = { __table: "profile" };

const exportedListTable = {
	...listTable,
	id: "id",
	userId: "userId",
	isCollaborative: "isCollaborative",
	kind: "kind",
	itemsCount: "itemsCount",
};
const exportedListItemTable = {
	...listItemTable,
	id: "id",
	listId: "listId",
	position: "position",
	addedAt: "addedAt",
	movieId: "movieId",
	tvId: "tvId",
	gameId: "gameId",
};
const exportedMovieTable = { ...movieTable, tmdbId: "tmdbId" };
const exportedTvTable = { ...tvTable, tmdbId: "tmdbId" };

function createSelectQuery(projection: unknown) {
	let fromTable: unknown = null;

	async function execute(): Promise<unknown[]> {
		if (fromTable === exportedListTable) {
			return state.list ? [state.list] : [];
		}
		if (fromTable === exportedListItemTable) {
			const sorted = [...state.items].sort(
				(a, b) =>
					a.position - b.position || a.addedAt.getTime() - b.addedAt.getTime(),
			);
			if (
				projection &&
				typeof projection === "object" &&
				"id" in (projection as Record<string, unknown>)
			) {
				return sorted.map((item) => ({ id: item.id }));
			}
			return sorted;
		}
		if (fromTable === exportedGameTable) {
			return [{ igdbId: 42 }];
		}
		return [];
	}

	const query = {
		from(table: unknown) {
			fromTable = table;
			return query;
		},
		where() {
			return query;
		},
		leftJoin() {
			return query;
		},
		orderBy() {
			return execute();
		},
		limit(count: number) {
			return execute().then((rows) => rows.slice(0, count));
		},
		// biome-ignore lint/suspicious/noThenProperty: test double
		then<TResult1 = unknown[], TResult2 = never>(
			onfulfilled?:
				| ((value: unknown[]) => TResult1 | PromiseLike<TResult1>)
				| null,
			onrejected?:
				| ((reason: unknown) => TResult2 | PromiseLike<TResult2>)
				| null,
		): Promise<TResult1 | TResult2> {
			return execute().then(onfulfilled, onrejected);
		},
	};

	return query;
}

const exportedGameTable = gameTable;

class InsertQuery {
	constructor(
		private readonly table: unknown,
		private readonly values: Record<string, unknown>,
	) {}

	onConflictDoNothing() {
		return this;
	}

	returning() {
		if (this.table === exportedListTable) {
			const kind = (this.values.kind ?? "movies") as "movies" | "games";
			state.createdKind = kind;
			state.list = {
				id: String(this.values.id ?? "lst-new"),
				userId: String(this.values.userId ?? "owner-1"),
				kind,
				isPublic: Boolean(this.values.isPublic ?? true),
				isCollaborative: false,
				systemKind: null,
				itemsCount: 0,
			};
			return Promise.resolve([state.list]);
		}
		if (this.table === exportedListItemTable) {
			if (state.lastInsertRejected) {
				return Promise.resolve([]);
			}
			const row: TestListItem = {
				id: String(this.values.id ?? "lit-new"),
				listId: String(this.values.listId),
				position: Number(this.values.position ?? 0),
				addedAt: new Date(),
				movieId: (this.values.movieId as number | null) ?? null,
				tvId: (this.values.tvId as number | null) ?? null,
				gameId: (this.values.gameId as number | null) ?? null,
			};
			state.items.push(row);
			return Promise.resolve([row]);
		}
		return Promise.resolve([this.values]);
	}
}

const db = {
	select: (projection?: unknown) => createSelectQuery(projection),
	insert: (table: unknown) => ({
		values: (values: Record<string, unknown>) => new InsertQuery(table, values),
	}),
	delete: () => ({
		where: async () => undefined,
	}),
	update: () => ({
		set: () => ({
			where: async () => undefined,
		}),
	}),
};

mock.module("@still/db", () => ({
	db,
	list: exportedListTable,
	listItem: exportedListItemTable,
	movie: exportedMovieTable,
	tv: exportedTvTable,
	game: exportedGameTable,
	reaction: reactionTable,
	eventLog: eventLogTable,
	profile: profileTable,
	LIST_SYSTEM_KIND_FAVORITES,
}));

mock.module("@still/realtime", () => ({
	listRoomId: (id: string) => `list:${id}`,
}));

const contextPlugin = new Elysia({ name: "context" }).derive(
	{ as: "global" },
	async ({ request }: { request: Request }) => {
		const id = request.headers.get("x-user-id");
		if (!id) return { user: null, session: null };
		return {
			user: { id, emailVerified: true },
			session: { id: `session-${id}` },
		};
	},
);

mock.module("../context", () => ({
	context: contextPlugin,
	freshContext: contextPlugin,
}));

mock.module("@still/auth", () => ({
	auth: {
		api: {
			getSession: async ({ headers }: { headers: Headers }) => {
				const id = headers.get("x-user-id");
				if (!id) return null;
				return { session: { id: `session-${id}` }, user: { id } };
			},
		},
		handler: () => new Response("ok"),
	},
}));

mock.module("@still/env/server", () => ({
	env: {
		CORS_ORIGIN: "*",
		BLOB_READ_WRITE_TOKEN: "",
		BLOB_STORE_ACCESS: "public",
	},
}));

mock.module("@vercel/blob", () => ({
	get: async () => null,
	put: async () => ({ url: "" }),
}));

mock.module("../lib/vercel-blob-image-put", () => ({
	vercelBlobImagePut: async () => ({ error: "not-used" }),
}));

mock.module("../lib/rate-limit", () => ({
	hit: () => ({ ok: true }),
}));

mock.module("../lib/tv-cache", () => ({
	ensureTvCached: async () => undefined,
}));

mock.module("../lib/favorites-list-sync", () => ({
	isFavoritesSystemList: () => false,
	repairFavoritesListPositions: async () => undefined,
	refreshListAggregates: async () => undefined,
}));

mock.module("../lib/list-collaborator-access", () => ({
	canEditList: async (userId: string | undefined, listRow: TestList | null) =>
		Boolean(userId && listRow && listRow.userId === userId),
	isListCollaborator: async () => false,
}));

mock.module("../lib/list-collaborators", () => ({
	fetchCollaboratedListsForPatron: async () => [],
	fetchListCollaborators: async () => [],
	inviteListCollaboratorByHandle: async () => ({ ok: true as const }),
	removeListCollaborator: async () => ({ ok: true as const }),
}));

mock.module("../lib/realtime-publish", () => ({
	publishRealtimeEvent: async () => {},
}));

mock.module("../lib/list-owner-log-scores", () => ({
	fetchOwnerLogScoresForListItems: async () => new Map(),
}));

mock.module("../lib/list-cover-posters", () => ({
	withCoverPosterPaths: async <T>(rows: T[]) => rows,
}));

mock.module("../lib/asset-store", () => ({
	getImageAsset: async () => null,
	isSensePersistedImageRef: () => false,
	putImageAsset: async () => ({ url: "" }),
}));

mock.module("../lib/adult-content-user-pref", () => ({
	getShowAdultContentForUser: async () => false,
}));

mock.module("../lib/patron-entitlements", () => ({
	loadPatronEntitlements: async () => ({
		planTier: "still",
		featureKeys: [],
	}),
}));

mock.module("../lib/plan-feature-access", () => ({
	patronHasPlanFeature: () => true,
	planFeatureRequiredBody: () => ({ error: "upgrade" }),
}));

mock.module("../lib/require-verified-email", () => ({
	assertEmailVerified: () => undefined,
	EmailVerificationRequiredError: class EmailVerificationRequiredError extends Error {},
	emailVerificationRequiredBody: () => ({ error: "verify" }),
	isPublicContentVisibility: () => true,
}));

mock.module("../lib/adult-content-sql", () => ({
	joinedTitleItemNotAdultSql: () => true,
}));

const { listsRoute } = await import("./lists");

function makeApp() {
	return new Elysia().use(listsRoute);
}

beforeEach(() => {
	state.list = {
		id: "lst-1",
		userId: "owner-1",
		kind: "movies",
		isPublic: true,
		isCollaborative: false,
		systemKind: null,
		itemsCount: 0,
	};
	state.createdKind = null;
	state.items = [];
	state.lastInsertRejected = false;
});

describe("list kind helpers", () => {
	test("omitted kind stores movies", () => {
		expect(resolveListKindOnCreate(undefined, null)).toBe("movies");
	});

	test("movies list rejects a game item", () => {
		const item = listItemKindFromAddBody({ gameId: 42 });
		expect(item).toBe("game");
		expect(validateListItemForKind("movies", item!)).toMatch(/belong/);
	});

	test("games list rejects a movie item", () => {
		const item = listItemKindFromAddBody({ movieId: 12 });
		expect(validateListItemForKind("games", item!)).toMatch(/belong/);
	});

	test("games list accepts a game item", () => {
		const item = listItemKindFromAddBody({ gameId: 42 });
		expect(validateListItemForKind("games", item!)).toBeNull();
	});
});

describe("lists route — kind", () => {
	test("creating a list without kind stores movies", async () => {
		const res = await makeApp().handle(
			new Request("http://localhost/api/lists", {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-user-id": "owner-1",
				},
				body: JSON.stringify({ title: "Co-op canon" }),
			}),
		);
		expect(res.status).toBe(200);
		expect(state.createdKind).toBe("movies");
	});

	test("adding a movie id to a games list is rejected", async () => {
		state.list = { ...state.list!, kind: "games" };
		const res = await makeApp().handle(
			new Request("http://localhost/api/lists/lst-1/items", {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-user-id": "owner-1",
				},
				body: JSON.stringify({ movieId: 12 }),
			}),
		);
		expect(res.status).toBe(400);
	});

	test("adding a game id to a movies list is rejected", async () => {
		const res = await makeApp().handle(
			new Request("http://localhost/api/lists/lst-1/items", {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-user-id": "owner-1",
				},
				body: JSON.stringify({ gameId: 42 }),
			}),
		);
		expect(res.status).toBe(400);
	});

	test("adding a game id to a games list is accepted", async () => {
		state.list = { ...state.list!, kind: "games" };
		const res = await makeApp().handle(
			new Request("http://localhost/api/lists/lst-1/items", {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-user-id": "owner-1",
				},
				body: JSON.stringify({ gameId: 42 }),
			}),
		);
		expect(res.status).toBe(200);
		const payload = (await res.json()) as { gameId: number | null };
		expect(payload.gameId).toBe(42);
	});
});
