import { describe, expect, test } from "bun:test";
import {
	createNativeDiscordHost,
	NATIVE_DISCORD_HOST_NAME,
	type NativePort,
	type NativeRuntime,
} from "./native-port";

type FakePort = NativePort & {
	posted: unknown[];
	disconnected: boolean;
	fireDisconnect(): void;
};

type Timer = { at: number; run: () => void; id: number };

/** Chrome's runtime as the extension sees it, with a host that is or is not installed. */
function fakeRuntime(options: { installed: boolean; statusReply?: unknown }) {
	const ports: FakePort[] = [];
	const statusCalls: Array<{ host: string; message: unknown }> = [];
	let lastError: { message: string } | undefined;
	const runtime: NativeRuntime = {
		connectNative(host) {
			const listeners: Array<() => void> = [];
			const port: FakePort = {
				name: host,
				posted: [],
				disconnected: false,
				postMessage(message) {
					this.posted.push(message);
				},
				disconnect() {
					this.disconnected = true;
				},
				onDisconnect: {
					addListener(listener) {
						listeners.push(listener);
					},
				},
				fireDisconnect() {
					for (const listener of listeners) listener();
				},
			};
			ports.push(port);
			if (!options.installed) {
				queueMicrotask(() => {
					lastError = {
						message: "Specified native messaging host not found.",
					};
					port.fireDisconnect();
					lastError = undefined;
				});
			}
			return port;
		},
		async sendNativeMessage(host, message) {
			statusCalls.push({ host, message });
			if (!options.installed) {
				throw new Error("Specified native messaging host not found.");
			}
			return options.statusReply;
		},
		get lastError() {
			return lastError;
		},
	};
	return { runtime, ports, statusCalls };
}

function fakeClock(start = 1_000_000) {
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

const ACTIVITY = {
	type: "sense-companion:activity" as const,
	service: "netflix",
	activity: {
		name: "Stranger Things",
		details: "Chapter One",
		state: null,
		largeImageText: null,
		smallImageKey: null,
		smallImageText: null,
		startTimestamp: null,
		endTimestamp: null,
		type: 3,
	},
	senseMedia: null,
	profileToken: "secret-pairing-token",
	sourceId: "browser-a",
};

const CLEAR = { type: "sense-companion:clear" as const, service: "Sense" };

describe("native Discord host", () => {
	test("activity goes to com.sense.companion without the pairing token", () => {
		const { runtime, ports } = fakeRuntime({ installed: true });
		const host = createNativeDiscordHost({ runtime, ...fakeClock() });
		expect(host.publish(ACTIVITY)).toBe(true);
		expect(host.publish(ACTIVITY)).toBe(true);
		expect(ports).toHaveLength(1);
		expect(ports[0]?.name).toBe(NATIVE_DISCORD_HOST_NAME);
		// The host would post Now Watching to Sense with a token. The
		// background already does that, so the host only sets Discord.
		expect(ports[0]?.posted[0]).not.toHaveProperty("profileToken");
		expect(ports[0]?.posted[0]).not.toHaveProperty("sourceId");
		expect(ports[0]?.posted[0]).toMatchObject({
			type: "sense-companion:activity",
			service: "netflix",
		});
	});

	test("a missing host is remembered so playback falls back quietly", async () => {
		const { runtime, ports } = fakeRuntime({ installed: false });
		const clock = fakeClock();
		const host = createNativeDiscordHost({ runtime, ...clock });
		host.publish(ACTIVITY);
		await Promise.resolve();
		expect(host.publish(ACTIVITY)).toBe(false);
		expect(ports).toHaveLength(1);
		// After the back-off it tries again, so a fresh install is picked up.
		clock.advance(5 * 60_000);
		host.publish(ACTIVITY);
		expect(ports).toHaveLength(2);
	});

	test("after a clear the helper is let go, so it does not run all day", () => {
		const { runtime, ports } = fakeRuntime({ installed: true });
		const clock = fakeClock();
		const host = createNativeDiscordHost({ runtime, ...clock });
		host.publish(ACTIVITY);
		host.publish(CLEAR);
		expect(ports[0]?.posted.at(-1)).toEqual(CLEAR);
		clock.advance(59_000);
		expect(ports[0]?.disconnected).toBe(false);
		clock.advance(1_000);
		expect(ports[0]?.disconnected).toBe(true);
		// The next title starts a fresh helper.
		host.publish(ACTIVITY);
		expect(ports).toHaveLength(2);
	});

	test("a new title before the idle timeout keeps the same helper", () => {
		const { runtime, ports } = fakeRuntime({ installed: true });
		const clock = fakeClock();
		const host = createNativeDiscordHost({ runtime, ...clock });
		host.publish(ACTIVITY);
		host.publish(CLEAR);
		clock.advance(30_000);
		host.publish(ACTIVITY);
		clock.advance(60_000);
		expect(ports[0]?.disconnected).toBe(false);
		expect(ports).toHaveLength(1);
	});

	test("a clear with no helper running does not start one", () => {
		const { runtime, ports } = fakeRuntime({ installed: true });
		const host = createNativeDiscordHost({ runtime, ...fakeClock() });
		expect(host.publish(CLEAR)).toBe(true);
		expect(ports).toHaveLength(0);
	});

	test("status maps the helper's reply", async () => {
		const connected = fakeRuntime({
			installed: true,
			statusReply: {
				type: "sense-companion:discord-status",
				connected: true,
				reason: "connected",
			},
		});
		expect(
			await createNativeDiscordHost({
				runtime: connected.runtime,
				...fakeClock(),
			}).status(),
		).toBe("connected");
		expect(connected.statusCalls[0]).toEqual({
			host: NATIVE_DISCORD_HOST_NAME,
			message: { type: "sense-companion:discord-status" },
		});

		const closed = fakeRuntime({
			installed: true,
			statusReply: { connected: false, reason: "closed" },
		});
		expect(
			await createNativeDiscordHost({
				runtime: closed.runtime,
				...fakeClock(),
			}).status(),
		).toBe("closed");

		const noClient = fakeRuntime({
			installed: true,
			statusReply: { connected: false, reason: "missing-client" },
		});
		expect(
			await createNativeDiscordHost({
				runtime: noClient.runtime,
				...fakeClock(),
			}).status(),
		).toBe("missing");
	});

	test("status says the helper is missing when it is not installed", async () => {
		const { runtime } = fakeRuntime({ installed: false });
		expect(
			await createNativeDiscordHost({ runtime, ...fakeClock() }).status(),
		).toBe("no-helper");
	});

	test("no native messaging API means no helper", async () => {
		const host = createNativeDiscordHost({ runtime: null, ...fakeClock() });
		expect(host.publish(ACTIVITY)).toBe(false);
		expect(await host.status()).toBe("no-helper");
	});
});
