import type { YouTubePlayer } from "@/lib/youtube-iframe-api";

/** YouTube's state numbers, from its IFrame API. */
const YOUTUBE_ENDED = 0;
const YOUTUBE_PAUSED = 2;
const YOUTUBE_CUED = 5;

export type PlaybackReading = {
	isPaused: boolean;
	time: number;
	/** 0 until it is known. */
	duration: number;
	/** 0 to 1. */
	volume: number;
};

/** The same few controls for a video of ours and for a YouTube frame. */
export type PlaybackHandle = {
	read: () => PlaybackReading;
	play: () => void;
	pause: () => void;
	/** `isFinal` is false while the patron is still dragging. */
	seek: (seconds: number, isFinal: boolean) => void;
	setVolume: (volume: number) => void;
	setMuted: (isMuted: boolean) => void;
};

export function videoPlayback(video: HTMLVideoElement): PlaybackHandle {
	return {
		read: () => ({
			isPaused: video.paused,
			time: video.currentTime,
			duration: Number.isFinite(video.duration) ? video.duration : 0,
			volume: video.muted ? 0 : video.volume,
		}),
		// Rejected when paused again before it starts; the next reading shows it.
		play: () => void video.play().catch(() => undefined),
		pause: () => video.pause(),
		seek: (seconds) => {
			video.currentTime = seconds;
		},
		setVolume: (volume) => {
			video.volume = volume;
			video.muted = volume === 0;
		},
		setMuted: (isMuted) => {
			video.muted = isMuted;
			if (!isMuted && video.volume === 0) video.volume = 1;
		},
	};
}

export function youTubePlayback(player: YouTubePlayer): PlaybackHandle {
	return {
		read: () => {
			const state = player.getPlayerState();
			return {
				isPaused:
					state === YOUTUBE_PAUSED ||
					state === YOUTUBE_ENDED ||
					state === YOUTUBE_CUED,
				time: player.getCurrentTime() ?? 0,
				duration: player.getDuration() ?? 0,
				volume: player.isMuted() ? 0 : (player.getVolume() ?? 100) / 100,
			};
		},
		play: () => player.playVideo(),
		pause: () => player.pauseVideo(),
		seek: (seconds, isFinal) => player.seekTo(seconds, isFinal),
		setVolume: (volume) => {
			player.setVolume(Math.round(volume * 100));
			if (volume === 0) player.mute();
			else player.unMute();
		},
		setMuted: (isMuted) => {
			if (isMuted) player.mute();
			else player.unMute();
		},
	};
}

/** A YouTube address set up for our own controls instead of YouTube's. */
export function theaterYouTubeSrc(src: string, origin: string): string {
	const url = new URL(src);
	url.searchParams.set("controls", "0");
	url.searchParams.set("enablejsapi", "1");
	url.searchParams.set("playsinline", "1");
	url.searchParams.set("rel", "0");
	url.searchParams.set("origin", origin);
	return url.toString();
}

export function formatPlaybackTime(seconds: number): string {
	const whole = Math.max(0, Math.floor(seconds));
	const hours = Math.floor(whole / 3600);
	const minutes = Math.floor((whole % 3600) / 60);
	const rest = String(whole % 60).padStart(2, "0");
	return hours > 0
		? `${hours}:${String(minutes).padStart(2, "0")}:${rest}`
		: `${minutes}:${rest}`;
}

export type PlaybackCommand =
	| "toggle"
	| "back"
	| "forward"
	| "louder"
	| "quieter"
	| "mute"
	| "fullscreen";

const COMMAND_BY_KEY: Readonly<Record<string, PlaybackCommand>> = {
	" ": "toggle",
	k: "toggle",
	arrowleft: "back",
	j: "back",
	arrowright: "forward",
	l: "forward",
	arrowup: "louder",
	arrowdown: "quieter",
	m: "mute",
	f: "fullscreen",
};

/** The shortcut for a key press, or null when it means something else here. */
export function playbackCommand(
	event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey">,
	focused: "button" | "slider" | "other",
): PlaybackCommand | null {
	if (event.ctrlKey || event.metaKey || event.altKey) return null;
	const key = event.key.toLowerCase();
	// Space presses the focused button; arrows move the focused slider.
	if (focused === "button" && key === " ") return null;
	if (focused === "slider" && key.startsWith("arrow")) return null;
	return COMMAND_BY_KEY[key] ?? null;
}
