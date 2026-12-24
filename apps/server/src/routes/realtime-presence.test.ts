import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Elysia } from "elysia";

const touchListingPresenceMock = mock(async () => ({
	occupantCount: 1,
	changed: true,
}));
const leaveListingPresenceMock = mock(async () => ({
	occupantCount: 0,
	changed: true,
}));
const getListingPresenceSnapshotMergedMock = mock(async () => ({
	viewerCount: 2,
	viewingPatrons: [
		{
			userId: "usr_friend",
			handle: "friend",
			displayName: "Friend",
			image: null,
			avatarIsAnimated: false,
			diaryMetalTier: null,
			planTier: "still",
			presenceState: "active",
		},
	],
}));

const resolveOnlinePresenceForViewerMock = mock(async () => [
	{ handle: "friend", state: "active" as const },
]);

const publishRealtimeEventMock = mock(async () => {});

const fetchPresenceStatusMock = mock(async () => "online" as const);
const savePresenceStatusMock = mock(
	async (_redis: unknown, _userId: string, _status: string) => true,
);

let presenceOnlineRateLimitOk = true;

mock.module("../lib/realtime-publish", () => ({
	publishRealtimeEvent: publishRealtimeEventMock,
}));

mock.module("../lib/rate-limit", () => ({
	hit: (key: string) => ({
		ok: key.startsWith("presence-online:") ? presenceOnlineRateLimitOk : true,
	}),
}));

mock.module("../lib/presence-redis", () => ({
	getPresenceRedis: () => ({}),
}));

mock.module("../lib/presence-status", () => ({
	fetchPresenceStatus: fetchPresenceStatusMock,
	savePresenceStatus: savePresenceStatusMock,
}));

mock.module("../lib/listing-presence", () => ({
	isListingPresenceRoom: (roomId: string) =>
		/^listing:movie:\d+$/.test(roomId) || /^listing:tv:\d+$/.test(roomId),
	touchListingPresence: touchListingPresenceMock,
	leaveListingPresence: leaveListingPresenceMock,
	getListingPresenceSnapshotMerged: getListingPresenceSnapshotMergedMock,
}));

mock.module("../lib/patron-presence", () => ({
	touchPatronAppPresence: touchListingPresenceMock,
	leavePatronAppPresence: leaveListingPresenceMock,
	resolveOnlinePresenceForViewer: resolveOnlinePresenceForViewerMock,
}));

mock.module("@still/auth", () => ({
	auth: {
		api: {
			getSession: async ({ headers }: { headers: Headers }) => {
				const id = headers.get("x-user-id");
				if (!id) return null;
				return {
					session: { id: `session-${id}` },
					user: { id, name: "Patron" },
				};
			},
		},
		handler: () => new Response("ok"),
	},
}));

const { realtimePresenceRoute } = await import("./realtime-presence");

const VALID_ROOM = "listing:movie:550";
const INVALID_ROOM = "review:rev_abc";

function makeApp() {
	return new Elysia().use(realtimePresenceRoute);
}

async function postPresence(input: {
	userId?: string;
	room: string;
	activityState?: "active" | "away";
}): Promise<Response> {
	return makeApp().handle(
		new Request("http://localhost/api/realtime/presence", {
			method: "POST",
			headers: {
				"content-type": "application/json",
				...(input.userId ? { "x-user-id": input.userId } : {}),
			},
			body: JSON.stringify({
				room: input.room,
				...(input.activityState ? { activityState: input.activityState } : {}),
			}),
		}),
	);
}

async function deletePresence(input: {
	userId?: string;
	room: string;
}): Promise<Response> {
	return makeApp().handle(
		new Request("http://localhost/api/realtime/presence", {
			method: "DELETE",
			headers: {
				"content-type": "application/json",
				...(input.userId ? { "x-user-id": input.userId } : {}),
			},
			body: JSON.stringify({ room: input.room }),
		}),
	);
}

async function getPresence(input: {
	userId?: string;
	room: string;
}): Promise<Response> {
	const url = new URL("http://localhost/api/realtime/presence");
	url.searchParams.set("room", input.room);
	return makeApp().handle(
		new Request(url, {
			method: "GET",
			headers: {
				...(input.userId ? { "x-user-id": input.userId } : {}),
			},
		}),
	);
}

describe("POST /api/realtime/presence", () => {
	beforeEach(() => {
		touchListingPresenceMock.mockClear();
		publishRealtimeEventMock.mockClear();
		touchListingPresenceMock.mockResolvedValue({
			occupantCount: 1,
			changed: true,
		});
	});

	test("requires sign-in", async () => {
		const response = await postPresence({ room: VALID_ROOM });
		expect(response.status).toBe(401);
	});

	test("rejects non-listing rooms", async () => {
		const response = await postPresence({
			userId: "usr_a",
			room: INVALID_ROOM,
		});
		expect(response.status).toBe(403);
		expect(touchListingPresenceMock).not.toHaveBeenCalled();
	});

	test("touches presence and publishes when occupancy changes", async () => {
		const response = await postPresence({
			userId: "usr_a",
			room: VALID_ROOM,
		});

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ ok: true });
		expect(touchListingPresenceMock).toHaveBeenCalledTimes(1);
		expect(touchListingPresenceMock.mock.calls[0]?.[1]).toBe(VALID_ROOM);
		expect(touchListingPresenceMock.mock.calls[0]?.[2]).toBe("usr_a");
		expect(touchListingPresenceMock.mock.calls[0]?.[4]).toBe("active");
		expect(publishRealtimeEventMock).toHaveBeenCalledTimes(1);
		expect(publishRealtimeEventMock).toHaveBeenCalledWith(VALID_ROOM, {
			type: "presence.updated",
		});
	});

	test("skips publish on heartbeat-only touch", async () => {
		touchListingPresenceMock.mockResolvedValueOnce({
			occupantCount: 2,
			changed: false,
		});

		const response = await postPresence({
			userId: "usr_a",
			room: VALID_ROOM,
		});

		expect(response.status).toBe(200);
		expect(publishRealtimeEventMock).not.toHaveBeenCalled();
	});

	test("forwards away activity state on heartbeat", async () => {
		const response = await postPresence({
			userId: "usr_a",
			room: VALID_ROOM,
			activityState: "away",
		});

		expect(response.status).toBe(200);
		expect(touchListingPresenceMock.mock.calls.at(-1)?.[4]).toBe("away");
	});
});

describe("PUT /api/realtime/presence/status", () => {
	beforeEach(() => {
		savePresenceStatusMock.mockClear();
		savePresenceStatusMock.mockResolvedValue(true);
		publishRealtimeEventMock.mockClear();
	});

	function putStatus(body: unknown, userId?: string) {
		return makeApp().handle(
			new Request("http://localhost/api/realtime/presence/status", {
				method: "PUT",
				headers: {
					"content-type": "application/json",
					...(userId ? { "x-user-id": userId } : {}),
				},
				body: JSON.stringify(body),
			}),
		);
	}

	test("requires sign-in", async () => {
		const response = await putStatus({ status: "away" });
		expect(response.status).toBe(401);
		expect(savePresenceStatusMock).not.toHaveBeenCalled();
	});

	test("saves the caller's own status and refreshes the open title page", async () => {
		const response = await putStatus(
			{ status: "offline", rooms: [VALID_ROOM] },
			"usr_a",
		);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ status: "offline" });
		expect(savePresenceStatusMock).toHaveBeenCalledWith({}, "usr_a", "offline");
		expect(
			(publishRealtimeEventMock.mock.calls as unknown[][]).map(
				(call) => call[0],
			),
		).toEqual(["patron:app", VALID_ROOM]);
	});

	test("rejects unknown statuses and rooms", async () => {
		expect((await putStatus({ status: "busy" }, "usr_a")).status).toBe(422);
		expect(
			(await putStatus({ status: "away", rooms: [INVALID_ROOM] }, "usr_a"))
				.status,
		).toBe(403);
		expect(savePresenceStatusMock).not.toHaveBeenCalled();
	});

	test("says so when the choice could not be kept", async () => {
		savePresenceStatusMock.mockResolvedValueOnce(false);
		const response = await putStatus({ status: "away" }, "usr_a");
		expect(response.status).toBe(503);
		expect(publishRealtimeEventMock).not.toHaveBeenCalled();
	});
});

describe("DELETE /api/realtime/presence", () => {
	beforeEach(() => {
		leaveListingPresenceMock.mockClear();
		publishRealtimeEventMock.mockClear();
		leaveListingPresenceMock.mockResolvedValue({
			occupantCount: 0,
			changed: true,
		});
	});

	test("requires sign-in", async () => {
		const response = await deletePresence({ room: VALID_ROOM });
		expect(response.status).toBe(401);
	});

	test("rejects non-listing rooms", async () => {
		const response = await deletePresence({
			userId: "usr_a",
			room: INVALID_ROOM,
		});
		expect(response.status).toBe(403);
		expect(leaveListingPresenceMock).not.toHaveBeenCalled();
	});

	test("leaves room and publishes when occupancy changes", async () => {
		const response = await deletePresence({
			userId: "usr_a",
			room: VALID_ROOM,
		});

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ ok: true });
		expect(leaveListingPresenceMock).toHaveBeenCalledWith(
			{},
			VALID_ROOM,
			"usr_a",
		);
		expect(publishRealtimeEventMock).toHaveBeenCalledWith(VALID_ROOM, {
			type: "presence.updated",
		});
	});
});

describe("GET /api/realtime/presence/online", () => {
	beforeEach(() => {
		resolveOnlinePresenceForViewerMock.mockClear();
		presenceOnlineRateLimitOk = true;
	});

	test("requires sign-in", async () => {
		const url = new URL("http://localhost/api/realtime/presence/online");
		url.searchParams.set("handles", "friend");
		const response = await makeApp().handle(new Request(url));
		expect(response.status).toBe(401);
	});

	test("returns presence rows with state", async () => {
		const url = new URL("http://localhost/api/realtime/presence/online");
		url.searchParams.set("handles", "friend");
		const response = await makeApp().handle(
			new Request(url, {
				headers: { "x-user-id": "usr_a" },
			}),
		);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			presence: [{ handle: "friend", state: "active" }],
			viewerStatus: "online",
		});
		expect(resolveOnlinePresenceForViewerMock).toHaveBeenCalledWith(
			"usr_a",
			["friend"],
			{},
			null,
		);
	});

	test("rate limits runaway /online polling", async () => {
		presenceOnlineRateLimitOk = false;
		const url = new URL("http://localhost/api/realtime/presence/online");
		url.searchParams.set("handles", "friend");
		const response = await makeApp().handle(
			new Request(url, {
				headers: { "x-user-id": "usr_a" },
			}),
		);

		expect(response.status).toBe(429);
		expect(resolveOnlinePresenceForViewerMock).not.toHaveBeenCalled();
	});
});

describe("GET /api/realtime/presence", () => {
	beforeEach(() => {
		getListingPresenceSnapshotMergedMock.mockClear();
	});

	test("requires sign-in", async () => {
		const response = await getPresence({ room: VALID_ROOM });
		expect(response.status).toBe(401);
	});

	test("rejects non-listing rooms", async () => {
		const response = await getPresence({
			userId: "usr_a",
			room: INVALID_ROOM,
		});
		expect(response.status).toBe(403);
		expect(getListingPresenceSnapshotMergedMock).not.toHaveBeenCalled();
	});

	test("returns server-filtered snapshot", async () => {
		const response = await getPresence({
			userId: "usr_a",
			room: VALID_ROOM,
		});

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			viewerCount: 2,
			viewingPatrons: [
				{
					userId: "usr_friend",
					handle: "friend",
					displayName: "Friend",
					image: null,
					avatarIsAnimated: false,
					diaryMetalTier: null,
					planTier: "still",
					presenceState: "active",
				},
			],
		});
		expect(getListingPresenceSnapshotMergedMock).toHaveBeenCalledWith(
			"usr_a",
			VALID_ROOM,
			{},
			null,
		);
	});
});
