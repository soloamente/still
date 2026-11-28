import { describe, expect, test } from "bun:test";
import type { CompanionActivityMessage } from "../presence/activity-log";
import {
	discordDesktopSocketUrl,
	publishDiscordDesktopActivity,
	requestDiscordDesktopStatus,
	resetDiscordDesktopSession,
} from "./desktop-client";

const CLIENT_ID = "123456789012345678";

type Discord = "accept" | "refuse" | "closed";

type FakeSocket = {
	url: string;
	onopen: ((event: Event) => void) | null;
	onmessage: ((event: MessageEvent) => void) | null;
	onclose: ((event: CloseEvent) => void) | null;
	onerror: ((event: Event) => void) | null;
	sent: string[];
	send(data: string): void;
	close(): void;
};

/**
 * Discord desktop as seen from the extension: the socket opens, then Discord
 * either sends the READY dispatch or closes with an RPC close code.
 */
function fakeDiscord(behaviour: Discord, sockets: FakeSocket[] = []) {
	return (url: string): FakeSocket => {
		const socket: FakeSocket = {
			url,
			onopen: null,
			onmessage: null,
			onclose: null,
			onerror: null,
			sent: [],
			send(data) {
				this.sent.push(data);
			},
			close() {
				this.onclose?.({ code: 1000, reason: "" } as CloseEvent);
			},
		};
		sockets.push(socket);
		setTimeout(() => {
			if (behaviour === "closed") {
				socket.onerror?.(new Event("error"));
				return;
			}
			socket.onopen?.(new Event("open"));
			setTimeout(() => {
				if (behaviour === "refuse") {
					socket.onclose?.({
						code: 4001,
						reason: "Invalid Origin",
					} as CloseEvent);
					return;
				}
				socket.onmessage?.({
					data: JSON.stringify({
						cmd: "DISPATCH",
						evt: "READY",
						data: { v: 1 },
					}),
				} as MessageEvent);
			}, 0);
		}, 0);
		return socket;
	};
}

function sentPayloads(socket: FakeSocket | undefined): unknown[] {
	return (socket?.sent ?? []).map((frame) => JSON.parse(frame) as unknown);
}

const PLAYING: CompanionActivityMessage = {
	type: "sense-companion:activity",
	service: "netflix",
	activity: {
		name: "Stranger Things",
		details: "Chapter One",
		state: null,
		largeImageKey: "https://image.tmdb.org/poster.jpg",
		largeImageText: "Stranger Things",
		smallImageKey: null,
		smallImageText: null,
		startTimestamp: 1_700_000_000,
		endTimestamp: 1_700_003_600,
		type: 3,
	},
	senseMedia: {
		provider: "netflix",
		kind: "episode",
		title: "Stranger Things",
		season: 4,
		episode: 1,
		positionSec: 30,
		durationSec: 3600,
	},
	profileButtonUrl: "https://sense.example/profile/ada",
};

describe("Discord desktop socket", () => {
	test("the socket URL carries the client id Discord requires", () => {
		// Without client_id Discord closes at once with 4000 "No Client ID Specified".
		expect(discordDesktopSocketUrl(6463, CLIENT_ID)).toBe(
			`ws://127.0.0.1:6463/?v=1&client_id=${CLIENT_ID}&encoding=json`,
		);
	});

	test("connected only after READY, then activity goes out as JSON text", async () => {
		resetDiscordDesktopSession();
		const sockets: FakeSocket[] = [];
		const status = await requestDiscordDesktopStatus({
			clientId: CLIENT_ID,
			ports: [6463],
			createSocket: fakeDiscord("accept", sockets),
		});
		expect(status).toBe("connected");
		expect(sockets[0]?.url).toBe(discordDesktopSocketUrl(6463, CLIENT_ID));
		// The websocket transport has no handshake frame: the URL is the handshake.
		expect(sockets[0]?.sent).toEqual([]);

		const posted = await publishDiscordDesktopActivity(PLAYING, {
			clientId: CLIENT_ID,
			now: 1_700_000_030_000,
		});
		expect(posted).toBe(true);
		expect(sentPayloads(sockets[0])[0]).toMatchObject({
			cmd: "SET_ACTIVITY",
			args: {
				activity: {
					type: 3,
					name: "with Sense",
					details: "Stranger Things",
					state: "S4 E1 - Chapter One",
					buttons: [
						{ label: "View profile", url: "https://sense.example/profile/ada" },
					],
				},
			},
		});
	});

	test("clearing sends SET_ACTIVITY without an activity", async () => {
		resetDiscordDesktopSession();
		const sockets: FakeSocket[] = [];
		const options = {
			clientId: CLIENT_ID,
			ports: [6463],
			createSocket: fakeDiscord("accept", sockets),
		};
		await publishDiscordDesktopActivity(PLAYING, {
			...options,
			now: 1_700_000_030_000,
		});
		await publishDiscordDesktopActivity(
			{ type: "sense-companion:clear", service: "netflix" },
			{ ...options, now: 1_700_000_040_000 },
		);
		const last = sentPayloads(sockets[0]).at(-1) as {
			cmd: string;
			args: Record<string, unknown>;
		};
		expect(last.cmd).toBe("SET_ACTIVITY");
		expect(last.args).toEqual({ pid: 1 });
	});

	test("an open socket that Discord then refuses is not connected", async () => {
		resetDiscordDesktopSession();
		const status = await requestDiscordDesktopStatus({
			clientId: CLIENT_ID,
			ports: [6463],
			createSocket: fakeDiscord("refuse"),
		});
		expect(status).toBe("refused");
	});

	test("after a refusal, playback ticks do not reopen the socket", async () => {
		resetDiscordDesktopSession();
		const sockets: FakeSocket[] = [];
		const options = {
			clientId: CLIENT_ID,
			ports: [6463],
			createSocket: fakeDiscord("refuse", sockets),
		};
		expect(
			await publishDiscordDesktopActivity(PLAYING, { ...options, now: 1 }),
		).toBe(false);
		expect(
			await publishDiscordDesktopActivity(PLAYING, { ...options, now: 2 }),
		).toBe(false);
		expect(sockets).toHaveLength(1);
		// Check again in the popup always tries afresh.
		await requestDiscordDesktopStatus(options);
		expect(sockets).toHaveLength(2);
	});

	test("a closed Discord stays disconnected", async () => {
		resetDiscordDesktopSession();
		const status = await requestDiscordDesktopStatus({
			clientId: CLIENT_ID,
			ports: [6463],
			createSocket: fakeDiscord("closed"),
		});
		expect(status).toBe("closed");
	});
});
