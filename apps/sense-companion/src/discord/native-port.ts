/**
 * Discord over the native messaging helper (`apps/sense-discord-helper`).
 *
 * Discord desktop refuses the extension's own websocket (4001 Invalid Origin:
 * the Sense app has no RPC origins), so the extension cannot set Watching by
 * itself. The helper talks to Discord over the named pipe, which has no
 * origin check. Chrome starts it for `com.sense.companion` and stops it when
 * the port closes; closing the pipe clears the status in Discord. Patrons
 * install it from sense.fans/companion.
 */

import {
	type DiscordActivityCommand,
	DiscordPresenceWriter,
} from "./presence-writer";

export const NATIVE_DISCORD_HOST_NAME = "com.sense.companion";

/** After Chrome says the helper is missing, wait this long before trying again. */
const MISSING_RETRY_MS = 5 * 60_000;
/** After a clear, keep the helper this long in case the next episode starts. */
const IDLE_DISCONNECT_MS = 60_000;

export type NativePort = {
	name: string;
	postMessage(message: unknown): void;
	disconnect(): void;
	onDisconnect: { addListener(listener: () => void): void };
};

/** The slice of `chrome.runtime` this module uses. */
export type NativeRuntime = {
	connectNative(host: string): NativePort;
	sendNativeMessage(host: string, message: unknown): Promise<unknown>;
	readonly lastError?: { message?: string } | undefined;
};

export type NativeDiscordStatus =
	| "connected"
	| "closed"
	| "missing"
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
	let missingUntil: number | null = null;
	let idleTimer: unknown = null;

	const cancelIdle = () => {
		if (idleTimer != null) clearTimer(idleTimer);
		idleTimer = null;
	};

	const connect = (): NativePort | null => {
		if (port) return port;
		if (!runtime) return null;
		if (missingUntil != null && now() < missingUntil) return null;
		let opened: NativePort;
		try {
			opened = runtime.connectNative(NATIVE_DISCORD_HOST_NAME);
		} catch (error) {
			missingUntil = now() + MISSING_RETRY_MS;
			console.info("Sense Companion: Discord helper unavailable", error);
			return null;
		}
		opened.onDisconnect.addListener(() => {
			const reason = runtime.lastError?.message;
			if (port === opened) port = null;
			cancelIdle();
			// A missing or broken helper disconnects with an error. A helper we
			// let go after a clear disconnects without one.
			if (reason) {
				missingUntil = now() + MISSING_RETRY_MS;
				console.info("Sense Companion: Discord helper disconnected", reason);
			}
		});
		// A fresh helper has a fresh Discord session that shows nothing yet.
		writer.reset();
		port = opened;
		missingUntil = null;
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
				cancelIdle();
				idleTimer = setTimer(() => {
					idleTimer = null;
					const idle = port;
					port = null;
					idle?.disconnect();
				}, IDLE_DISCONNECT_MS);
				return true;
			}
			const active = connect();
			if (!active) return false;
			cancelIdle();
			const command = writer.next(message, now());
			if (command) active.postMessage(activityMessage(clientId, command));
			return true;
		},
		async status() {
			if (!runtime) return "no-helper";
			if (!clientId) return "missing";
			try {
				const request: NativeDiscordMessage = {
					type: "sense-companion:discord-status",
					clientId,
				};
				const reply = (await runtime.sendNativeMessage(
					NATIVE_DISCORD_HOST_NAME,
					request,
				)) as { connected?: unknown; reason?: unknown } | undefined;
				if (reply?.connected === true) return "connected";
				if (reply?.reason === "missing-client") return "missing";
				return "closed";
			} catch (error) {
				console.info("Sense Companion: Discord helper unavailable", error);
				return "no-helper";
			}
		},
	};
}

/** Chrome's runtime when the extension has the nativeMessaging permission. */
export function readNativeRuntime(): NativeRuntime | null {
	const chromeGlobal = (
		globalThis as { chrome?: { runtime?: Partial<NativeRuntime> } }
	).chrome;
	const runtime = chromeGlobal?.runtime;
	if (
		typeof runtime?.connectNative !== "function" ||
		typeof runtime.sendNativeMessage !== "function"
	) {
		return null;
	}
	return runtime as NativeRuntime;
}
