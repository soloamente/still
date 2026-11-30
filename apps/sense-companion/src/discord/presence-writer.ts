import {
	buildClearActivity,
	buildSetWatchingActivity,
	DISCORD_PAUSE_TIMESTAMP_DRIFT_MS,
	type DiscordPlaybackTimestamps,
	type DiscordPresenceDecision,
	decideDiscordPresence,
	playbackTimestampsStable,
} from "../../../sense-companion-host/src/discord-presence";
import type { CompanionActivityMessage } from "../presence/activity-log";

/** One Discord RPC command, ready for the websocket or the native helper. */
export type DiscordActivityCommand =
	| ReturnType<typeof buildSetWatchingActivity>
	| ReturnType<typeof buildClearActivity>;

/**
 * Turns playback messages into Discord SET_ACTIVITY commands for one Discord
 * session, skipping repeats so a playback tick every few seconds does not
 * rewrite the same status. Used by both the websocket and the native helper.
 */
export class DiscordPresenceWriter {
	private nonce = 0;
	private lastKey: string | null = null;
	private lastTimestamps: DiscordPlaybackTimestamps | null = null;
	private pausedSince: number | null = null;

	constructor(private readonly pid: number) {}

	/** The command to send now, or null when Discord already shows this. */
	next(
		message: CompanionActivityMessage & {
			profileButtonUrl?: string | null;
			titleButtonUrl?: string | null;
		},
		now: number,
	): DiscordActivityCommand | null {
		const next = decideDiscordPresence({
			message,
			now,
			pausedSince: this.pausedSince,
		});
		this.pausedSince = next.pausedSince;
		return this.commandFor(next.decision);
	}

	/** A new Discord session shows nothing yet, so the next title must be sent. */
	reset(): void {
		this.lastKey = null;
		this.lastTimestamps = null;
	}

	private commandFor(
		decision: DiscordPresenceDecision,
	): DiscordActivityCommand | null {
		switch (decision.action) {
			case "hold":
				return null;
			case "clear": {
				if (this.lastKey === "clear") return null;
				this.lastKey = "clear";
				this.lastTimestamps = null;
				return buildClearActivity({ pid: this.pid, nonce: this.nextNonce() });
			}
			case "set": {
				const key = `${decision.activityType}\0${decision.title}\0${decision.details ?? ""}\0${decision.state ?? ""}\0${decision.largeText ?? ""}\0${decision.largeImage ?? ""}\0${decision.smallImage ?? ""}\0${decision.smallText ?? ""}\0${decision.profileButtonUrl ?? ""}\0${decision.titleButtonUrl ?? ""}`;
				const drift =
					decision.smallText === "Paused"
						? DISCORD_PAUSE_TIMESTAMP_DRIFT_MS
						: undefined;
				if (
					this.lastKey === key &&
					playbackTimestampsStable(
						this.lastTimestamps,
						decision.timestamps,
						drift,
					)
				) {
					return null;
				}
				this.lastKey = key;
				this.lastTimestamps = decision.timestamps;
				return buildSetWatchingActivity({
					pid: this.pid,
					nonce: this.nextNonce(),
					activityType: decision.activityType,
					title: decision.title,
					details: decision.details,
					largeImage: decision.largeImage,
					largeText: decision.largeText,
					smallImage: decision.smallImage,
					smallText: decision.smallText,
					state: decision.state,
					timestamps: decision.timestamps,
					profileButtonUrl: decision.profileButtonUrl,
					titleButtonUrl: decision.titleButtonUrl,
				});
			}
			default: {
				const unreachable: never = decision;
				throw new Error(`Unknown Discord presence action: ${unreachable}`);
			}
		}
	}

	private nextNonce(): string {
		this.nonce += 1;
		return String(this.nonce);
	}
}
