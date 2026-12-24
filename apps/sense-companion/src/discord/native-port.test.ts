import { describe, expect, test } from "bun:test";
import type { CompanionActivityMessage } from "../presence/activity-log";
import {
	createNativeDiscordHost,
	NATIVE_DISCORD_HOST_NAME,
	type NativePort,
	type NativeRuntime,
} from "./native-port";

const CLIENT_ID = "123456789012345678";

type FakePort = NativePort & {
	posted: Array<Record<string, unknown>>;
	disconnected: boolean;
	fireDisconnect(error?: string): void;
	reply(answer: { connected: boolean; reason: string }): void;
};

type Timer = { at: number; run: () => void; id: number };

/** Chrome's runtime as the extension sees it, with a helper that is or is not installed. */
function fakeRuntime(options: { installed: boolean }) {
	const ports: FakePort[] = [];
	let lastError: { message: string } | undefined;
	const runtime: NativeRuntime = {
		connectNative(host) {
			const listeners: Array<() => void> = [];
			const readers: Array<(message: unknown) => void> = [];
			const port: FakePort = {
				name: host,
				posted: [],
				disconnected: false,
				postMessage(message) {
					this.posted.push(message as Record<string, unknown>);
				},
				disconnect() {
					this.disconnected = true;
				},
				onDisconnect: {
					addListener(listener) {
						listeners.push(listener);
					},
				},
				onMessage: {
					addListener(listener) {
						readers.push(listener);
					},
				},
				fireDisconnect(error) {
					lastError = error ? { message: error } : undefined;
					for (const listener of listeners) listener();
					lastError = undefined;
				},
				reply(answer) {
					const message = { type: "sense-companion:discord-status", ...answer };
					for (const reader of readers) reader(message);
				},
			};
			ports.push(port);
			if (!options.installed) {
				queueMicrotask(() => {
					port.fireDisconnect("Specified native messaging host not found.");
				});
			}
			return port;
		},
		get lastError() {
			return lastError;
		},
	};
	return { runtime, ports };
}

function fakeClock(start = 1_700_000_030_000) {
	let now = start;
	let nextId = 1;
	let timers: Timer[] = [];
	return {
		now: () => now,
		setTimer(run: () => void, ms: number) {
			const id = nextId++;
			timers.push({ at: now + ms, run, id });
			return id;
		},
		clearTimer(id: unknown) {
			timers = timers.filter((timer) => timer.id !== id);
		},
		advance(ms: number) {
			now += ms;
			const due = timers.filter((timer) => timer.at <= now);
			timers = timers.filter((timer) => timer.at > now);
			for (const timer of due) timer.run();
		},
	};
}

const PLAYING = {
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
	profileToken: "secret-pairing-token",
	sourceId: "browser-a",
} satisfies CompanionActivityMessage & Record<string, unknown>;

const CLEAR: CompanionActivityMessage = {
	type: "sense-companion:clear",
	service: "Sense",
};

function host(
	runtime: NativeRuntime | null,
	clock = fakeClock(),
	clientId: string | null = CLIENT_ID,
) {
	return createNativeDiscordHost({ runtime, clientId, ...clock });
}

describe("native Discord helper", () => {
	test("the helper gets the finished Discord activity, never the pairing token", () => {
		const { runtime, ports } = fakeRuntime({ installed: true });
		expect(host(runtime).publish(PLAYING)).toBe(true);
		expect(ports).toHaveLength(1);
		expect(ports[0]?.name).toBe(NATIVE_DISCORD_HOST_NAME);
		expect(ports[0]?.posted[0]).toMatchObject({
			type: "sense-companion:discord-activity",
			clientId: CLIENT_ID,
			activity: {
				type: 3,
				name: "with Sense",
				details: "Stranger Things",
				state: "S4 E1 - Chapter One",
			},
		});
		expect(JSON.stringify(ports[0]?.posted)).not.toContain("secret");
	});

	test("the same title on the next tick is not sent again", () => {
		const { runtime, ports } = fakeRuntime({ installed: true });
		const clock = fakeClock();
		const helper = host(runtime, clock);
		helper.publish(PLAYING);
		clock.advance(5_000);
		helper.publish(PLAYING);
		expect(ports[0]?.posted).toHaveLength(1);
	});

	test("a clear sends a null activity, then lets the helper go after five minutes", () => {
		const { runtime, ports } = fakeRuntime({ installed: true });
		const clock = fakeClock();
		const helper = host(runtime, clock);
		helper.publish(PLAYING);
		helper.publish(CLEAR);
		expect(ports[0]?.posted.at(-1)).toEqual({
			type: "sense-companion:discord-activity",
			clientId: CLIENT_ID,
			activity: null,
		});
		clock.advance(5 * 60_000 - 1_000);
		expect(ports[0]?.disconnected).toBe(false);
		clock.advance(1_000);
		expect(ports[0]?.disconnected).toBe(true);
		// The next title starts a fresh helper and is sent again in full.
		helper.publish(PLAYING);
		expect(ports).toHaveLength(2);
		expect(ports[1]?.posted[0]).toMatchObject({
			activity: { details: "Stranger Things" },
		});
	});

	test("a new title before the idle timeout keeps the same helper", () => {
		const { runtime, ports } = fakeRuntime({ installed: true });
		const clock = fakeClock();
		const helper = host(runtime, clock);
		helper.publish(PLAYING);
		helper.publish(CLEAR);
		clock.advance(30_000);
		helper.publish(PLAYING);
		clock.advance(5 * 60_000);
		expect(ports[0]?.disconnected).toBe(false);
		expect(ports).toHaveLength(1);
	});

	test("a clear with no helper running does not start one", () => {
		const { runtime, ports } = fakeRuntime({ installed: true });
		expect(host(runtime).publish(CLEAR)).toBe(true);
		expect(ports).toHaveLength(0);
	});

	test("a missing helper is remembered so playback falls back quietly", async () => {
		const { runtime, ports } = fakeRuntime({ installed: false });
		const clock = fakeClock();
		const helper = host(runtime, clock);
		helper.publish(PLAYING);
		await Promise.resolve();
		expect(helper.publish(PLAYING)).toBe(false);
		expect(ports).toHaveLength(1);
		// After the back-off it tries again, so a fresh install is picked up.
		clock.advance(5 * 60_000);
		helper.publish(PLAYING);
		expect(ports).toHaveLength(2);
	});

	test("status asks over one lasting connection, not a new one each time", async () => {
		const { runtime, ports } = fakeRuntime({ installed: true });
		const helper = host(runtime);
		const first = helper.status();
		ports[0]?.reply({ connected: true, reason: "connected" });
		expect(await first).toBe("connected");
		expect(ports[0]?.posted[0]).toEqual({
			type: "sense-companion:discord-status",
			clientId: CLIENT_ID,
		});

		helper.publish(PLAYING);
		const second = helper.status();
		ports[0]?.reply({ connected: true, reason: "connected" });
		expect(await second).toBe("connected");
		expect(ports).toHaveLength(1);
	});

	test("status maps the helper's other replies", async () => {
		for (const [reason, status] of [
			["closed", "closed"],
			["missing-client", "missing"],
		] as const) {
			const { runtime, ports } = fakeRuntime({ installed: true });
			const answer = host(runtime).status();
			ports[0]?.reply({ connected: false, reason });
			expect(await answer).toBe(status);
		}
	});

	test("checks made at the same time share one question", async () => {
		const { runtime, ports } = fakeRuntime({ installed: true });
		const helper = host(runtime);
		const answers = [helper.status(), helper.status()];
		expect(ports[0]?.posted).toHaveLength(1);
		ports[0]?.reply({ connected: true, reason: "connected" });
		expect(await Promise.all(answers)).toEqual(["connected", "connected"]);
	});

	test("a slow Discord is not a missing helper, and the connection stays", async () => {
		const { runtime, ports } = fakeRuntime({ installed: true });
		const clock = fakeClock();
		const helper = host(runtime, clock);
		const answer = helper.status();
		clock.advance(45_000);
		expect(await answer).toBe("slow");
		expect(ports[0]?.disconnected).toBe(false);
	});

	test("a check with nothing playing lets the helper go later", async () => {
		const { runtime, ports } = fakeRuntime({ installed: true });
		const clock = fakeClock();
		const answer = host(runtime, clock).status();
		ports[0]?.reply({ connected: true, reason: "connected" });
		await answer;
		clock.advance(5 * 60_000);
		expect(ports[0]?.disconnected).toBe(true);
	});

	test("status says the helper is missing when it is not installed", async () => {
		const { runtime } = fakeRuntime({ installed: false });
		expect(await host(runtime).status()).toBe("no-helper");
	});

	test("checking again looks for a new install without waiting", async () => {
		const { runtime, ports } = fakeRuntime({ installed: false });
		const helper = host(runtime);
		await helper.status();
		await helper.status();
		expect(ports).toHaveLength(2);
	});

	test("a helper that stopped is started again within seconds", () => {
		const { runtime, ports } = fakeRuntime({ installed: true });
		const clock = fakeClock();
		const helper = host(runtime, clock);
		helper.publish(PLAYING);
		ports[0]?.fireDisconnect("Native host has exited.");
		clock.advance(10_000);
		expect(helper.publish(PLAYING)).toBe(true);
		expect(ports).toHaveLength(2);
		expect(ports[1]?.posted).toHaveLength(1);
	});

	test("no client id in this build means nothing to send", async () => {
		const { runtime, ports } = fakeRuntime({ installed: true });
		const helper = host(runtime, fakeClock(), null);
		expect(helper.publish(PLAYING)).toBe(false);
		expect(ports).toHaveLength(0);
		expect(await helper.status()).toBe("missing");
	});

	test("no native messaging API means no helper", async () => {
		const helper = host(null);
		expect(helper.publish(PLAYING)).toBe(false);
		expect(await helper.status()).toBe("no-helper");
	});
});
