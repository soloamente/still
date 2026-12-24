import { browser } from "wxt/browser";

import { SENSE_COMPANION_ORIGIN } from "../pairing/origin";
import type { CompanionActivityMessage } from "../presence/activity-log";
import { readSenseDiscordClientId } from "./application-id";
import {
	type DiscordDesktopConnectionStatus,
	publishDiscordDesktopActivity,
	requestDiscordDesktopStatus,
} from "./desktop-client";
import {
	createNativeDiscordHost,
	type NativeDiscordHost,
	readNativeRuntime,
} from "./native-port";

/** Where patrons download Sense Discord Helper (apps/sense-discord-helper). */
export const DISCORD_HELPER_DOWNLOAD_URL = `${SENSE_COMPANION_ORIGIN}/companion#discord-helper`;

export type DiscordDesktopStatus =
	| "checking"
	| "connected"
	| "closed"
	| "refused"
	| "missing"
	| "slow"
	| "no-helper";

/** Connected is green. Every other settled state is red. */
export function discordStatusTone(
	status: DiscordDesktopStatus,
): "checking" | "connected" | "disconnected" {
	switch (status) {
		case "checking":
			return "checking";
		case "connected":
			return "connected";
		case "closed":
		case "refused":
		case "missing":
		case "slow":
		case "no-helper":
			return "disconnected";
		default: {
			const neverStatus: never = status;
			return neverStatus;
		}
	}
}

export function discordStatusCopy(status: DiscordDesktopStatus): string {
	switch (status) {
		case "checking":
			return "Checking Discord…";
		case "connected":
			return "Discord is connected.";
		case "closed":
			return "Open the Discord desktop app, then check again.";
		case "refused":
			return "Discord is open but blocked this browser from setting your status.";
		case "missing":
			return "Discord is not configured in this extension build.";
		case "slow":
			return "Discord hasn't answered yet. Check again in a minute.";
		case "no-helper":
			return "Install the Sense Discord helper on this PC, then check again.";
		default: {
			const neverStatus: never = status;
			return neverStatus;
		}
	}
}

type DiscordHostMessage = CompanionActivityMessage & {
	profileToken?: string;
	sourceId?: string;
	profileButtonUrl?: string | null;
	titleButtonUrl?: string | null;
	discordFields?: {
		name?: string | null;
		details?: string | null;
		state?: string | null;
		largeText?: string | null;
	};
};

/**
 * Discord refuses the extension's own websocket (4001 Invalid Origin), so the
 * native helper is the path that works. The websocket stays as a fallback in
 * case Discord ever accepts the extension's origin.
 */
export function routeDiscordPublish<
	Message extends Parameters<NativeDiscordHost["publish"]>[0],
>(
	message: Message,
	input: {
		native: Pick<NativeDiscordHost, "publish">;
		publishWebsocket: (message: Message) => Promise<boolean>;
	},
): void {
	if (input.native.publish(message)) return;
	void input.publishWebsocket(message).catch((error: unknown) => {
		console.info("Sense Companion Discord publish failed", error);
	});
}

export async function routeDiscordStatus(input: {
	native: Pick<NativeDiscordHost, "status">;
	websocketStatus: () => Promise<DiscordDesktopConnectionStatus>;
}): Promise<Exclude<DiscordDesktopStatus, "checking">> {
	const native = await input.native.status();
	if (native !== "no-helper") return native;
	const websocket = await input.websocketStatus();
	// Without the helper a refusal is the expected answer: say what fixes it.
	return websocket === "refused" ? "no-helper" : websocket;
}

let nativeHost: NativeDiscordHost | null = null;

/** The background's one helper connection. Pages ask it through a message. */
function sharedNativeHost(): NativeDiscordHost {
	nativeHost ??= createNativeDiscordHost({
		runtime: readNativeRuntime(),
		clientId: readSenseDiscordClientId(),
	});
	return nativeHost;
}

const DISCORD_CHECK_MESSAGE = "sense-companion:discord-check";

export function isDiscordCheckMessage(value: unknown): boolean {
	return (
		(value as { type?: unknown } | null | undefined)?.type ===
		DISCORD_CHECK_MESSAGE
	);
}

/** Background only: whether Discord will show the status. */
export async function readDiscordStatus(): Promise<
	Exclude<DiscordDesktopStatus, "checking">
> {
	return routeDiscordStatus({
		native: sharedNativeHost(),
		websocketStatus: () => requestDiscordDesktopStatus(),
	});
}

/** For the extension's pages. The background owns the connection. */
export async function requestDiscordStatus(): Promise<DiscordDesktopStatus> {
	try {
		const status: DiscordDesktopStatus | undefined =
			await browser.runtime.sendMessage({ type: DISCORD_CHECK_MESSAGE });
		return status ?? "slow";
	} catch (error) {
		console.error("Sense Companion Discord check failed", error);
		return "slow";
	}
}

/** Push playback to Discord desktop: native helper first, local websocket as fallback. */
export function postDiscordHostMessage(message: DiscordHostMessage): boolean {
	routeDiscordPublish(message, {
		native: sharedNativeHost(),
		publishWebsocket: (next) => publishDiscordDesktopActivity(next),
	});
	return true;
}
