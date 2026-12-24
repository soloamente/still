/**
 * Discord over the native messaging helper (`apps/sense-discord-helper`).
 *
 * Discord desktop refuses the extension's own websocket (4001 Invalid Origin:
 * the Sense app has no RPC origins), so the extension cannot set Watching by
 * itself. The helper talks to Discord over the named pipe, which has no
 * origin check. Chrome starts it for `com.sense.companion` and stops it when
 * the port closes; closing the pipe clears the status in Discord. Patrons
 * install it from sense.fans/companion.
 *
 * Discord answers the first connections at once, then makes new ones wait (15
 * to 35 seconds measured). So one port is kept and shared: only the background
 * opens it, and status checks go over it too.
 */

import {
	type DiscordActivityCommand,
	DiscordPresenceWriter,
} from "./presence-writer";

export const NATIVE_DISCORD_HOST_NAME = "com.sense.companion";

/** After Chrome says the helper is missing, wait this long before trying again. */
const MISSING_RETRY_MS = 5 * 60_000;
/** A helper that ran and stopped is there, so try it again soon. */
const STOPPED_RETRY_MS = 10_000;
/** With nothing playing, keep the helper this long: a new one may have to wait. */
const IDLE_DISCONNECT_MS = 5 * 60_000;
/** Longer than the slowest answer measured from Discord. */
const STATUS_TIMEOUT_MS = 45_000;
/** Chrome's words when it could not start the helper at all. */
const MISSING_REASON = /not found|forbidden|failed to start/i;

export type NativePort = {
	name: string;
	postMessage(message: unknown): void;
	disconnect(): void;
	onDisconnect: { addListener(listener: () => void): void };
	onMessage: { addListener(listener: (message: unknown) => void): void };
};

/** The slice of `chrome.runtime` this module uses. */
export type NativeRuntime = {
	connectNative(host: string): NativePort;
	readonly lastError?: { message?: string } | undefined;
};

export type NativeDiscordStatus =
	| "connected"
	| "closed"
	| "missing"
	| "slow"
	| "no-helper";

type PlaybackMessage = Parameters<DiscordPresenceWriter["next"]>[0];

export type NativeDiscordHost = {
	/** False when the helper is not installed, so the caller can fall back. */
	publish(message: PlaybackMessage): boolean;
	status(): Promise<NativeDiscordStatus>;
};

/**
 * The extension builds the finished Discord activity and the helper only
 * relays it. Nothing else reaches the helper: no pairing token, no page URL.
 */
export type NativeDiscordMessage =
	| {
			type: "sense-companion:discord-activity";
			clientId: string;
			activity: Record<string, unknown> | null;
	  }
	| { type: "sense-companion:discord-status"; clientId: string };

function readStatusReply(message: unknown): NativeDiscordStatus | null {
	const reply = message as {
		type?: unknown;
		connected?: unknown;
		reason?: unknown;
	} | null;
	if (reply?.type !== "sense-companion:discord-status") return null;
	if (reply.connected === true) return "connected";
	return reply.reason === "missing-client" ? "missing" : "closed";
}

function activityMessage(
	clientId: string,
	command: DiscordActivityCommand,
): NativeDiscordMessage {
	const args = command.args as { activity?: Record<string, unknown> };
	return {
		type: "sense-companion:discord-activity",
		clientId,
		activity: args.activity ?? null,
	};
}

export function createNativeDiscordHost(input: {
	runtime: NativeRuntime | null;
	clientId: string | null;
	now?: () => number;
	setTimer?: (run: () => void, ms: number) => unknown;
	clearTimer?: (id: unknown) => void;
}): NativeDiscordHost {
	const { runtime, clientId } = input;
	const now = input.now ?? Date.now;
	const setTimer =
		input.setTimer ?? ((run: () => void, ms: number) => setTimeout(run, ms));
	const clearTimer =
		input.clearTimer ??
		((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>));

	// The helper sets its own pid; this one is never sent.
	const writer = new DiscordPresenceWriter(0);
	let port: NativePort | null = null;
	let retryAt: number | null = null;
	let idleTimer: unknown = null;
	let showing = false;
	let check: {
		answer: Promise<NativeDiscordStatus>;
		settle: (status: NativeDiscordStatus) => void;
	} | null = null;

	const cancelIdle = () => {
		if (idleTimer != null) clearTimer(idleTimer);
		idleTimer = null;
	};

	const releaseWhenIdle = () => {
		cancelIdle();
		idleTimer = setTimer(() => {
			idleTimer = null;
			const idle = port;
			port = null;
			idle?.disconnect();
		}, IDLE_DISCONNECT_MS);
	};

	const connect = (askedByPerson = false): NativePort | null => {
		if (port) return port;
		if (!runtime) return null;
		if (!askedByPerson && retryAt != null && now() < retryAt) return null;
		let opened: NativePort;
		try {
			opened = runtime.connectNative(NATIVE_DISCORD_HOST_NAME);
		} catch (error) {
			retryAt = now() + MISSING_RETRY_MS;
			console.info("Sense Companion: Discord helper unavailable", error);
			return null;
		}
		opened.onDisconnect.addListener(() => {
			const reason = runtime.lastError?.message;
			// A port we let go must not touch the one that replaced it.
			if (port !== opened) return;
			port = null;
			cancelIdle();
			const isMissing = reason != null && MISSING_REASON.test(reason);
			if (reason) {
				retryAt = now() + (isMissing ? MISSING_RETRY_MS : STOPPED_RETRY_MS);
				console.info("Sense Companion: Discord helper disconnected", reason);
			}
			check?.settle(isMissing ? "no-helper" : "slow");
		});
		opened.onMessage.addListener((message) => {
			const status = readStatusReply(message);
			if (status) check?.settle(status);
		});
		// A fresh helper has a fresh Discord session that shows nothing yet.
		writer.reset();
		port = opened;
		retryAt = null;
		return opened;
	};

	return {
		publish(message) {
			if (!clientId) return false;
			if (message.type === "sense-companion:clear") {
				// Nothing is showing when the helper is not running.
				if (!port) return runtime != null;
				const command = writer.next(message, now());
				if (command) port.postMessage(activityMessage(clientId, command));
				// Repeated clears must not keep pushing the release back.
				if (showing || idleTimer == null) releaseWhenIdle();
				showing = false;
				return true;
			}
			const active = connect();
			if (!active) return false;
			cancelIdle();
			showing = true;
			const command = writer.next(message, now());
			if (command) active.postMessage(activityMessage(clientId, command));
			return true;
		},
		async status() {
			if (!runtime) return "no-helper";
			if (!clientId) return "missing";
			if (check) return check.answer;
			const active = connect(true);
			if (!active) return "no-helper";
			if (!showing) releaseWhenIdle();

			let resolveAnswer: (status: NativeDiscordStatus) => void = () => {};
			const answer = new Promise<NativeDiscordStatus>((resolve) => {
				resolveAnswer = resolve;
			});
			const settle = (status: NativeDiscordStatus) => {
				clearTimer(timeout);
				check = null;
				resolveAnswer(status);
			};
			const timeout = setTimer(() => settle("slow"), STATUS_TIMEOUT_MS);
			check = { answer, settle };
			const request: NativeDiscordMessage = {
				type: "sense-companion:discord-status",
				clientId,
			};
			active.postMessage(request);
			return answer;
		},
	};
}

/** Chrome's runtime when the extension has the nativeMessaging permission. */
export function readNativeRuntime(): NativeRuntime | null {
	const chromeGlobal = (
		globalThis as { chrome?: { runtime?: Partial<NativeRuntime> } }
	).chrome;
	const runtime = chromeGlobal?.runtime;
	if (typeof runtime?.connectNative !== "function") return null;
	return runtime as NativeRuntime;
}
