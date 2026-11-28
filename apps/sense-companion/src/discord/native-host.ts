import type { CompanionActivityMessage } from "../presence/activity-log";
import {
	publishDiscordDesktopActivity,
	requestDiscordDesktopStatus,
} from "./desktop-client";

export type DiscordDesktopStatus =
	| "checking"
	| "connected"
	| "closed"
	| "refused"
	| "missing";

/** Connected is green. Closed, refused and a missing app id are all red. */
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
		default: {
			const neverStatus: never = status;
			return neverStatus;
		}
	}
}

/**
 * Whether Discord desktop accepted the extension (sent READY), not just
 * opened a socket. Store builds use the extension only — no helper install.
 */
export async function requestDiscordStatus(): Promise<DiscordDesktopStatus> {
	const status = await requestDiscordDesktopStatus();
	return status;
}

/** Push playback to Discord desktop over the local websocket IPC. */
export function postDiscordHostMessage(
	message: CompanionActivityMessage & {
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
	},
): boolean {
	void publishDiscordDesktopActivity(message).catch((error: unknown) => {
		console.info("Sense Companion Discord publish failed", error);
	});
	return true;
}
