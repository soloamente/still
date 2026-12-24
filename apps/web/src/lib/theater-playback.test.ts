import { describe, expect, test } from "bun:test";

import {
	formatPlaybackTime,
	playbackCommand,
	theaterYouTubeSrc,
} from "./theater-playback";

const press = (key: string, ctrlKey = false) => ({
	key,
	ctrlKey,
	metaKey: false,
	altKey: false,
});

describe("formatPlaybackTime", () => {
	test("reads like a clock", () => {
		expect(formatPlaybackTime(0)).toBe("0:00");
		expect(formatPlaybackTime(65.9)).toBe("1:05");
		expect(formatPlaybackTime(3725)).toBe("1:02:05");
	});
});

describe("playbackCommand", () => {
	test("maps the usual player keys", () => {
		expect(playbackCommand(press(" "), "other")).toBe("toggle");
		expect(playbackCommand(press("ArrowRight"), "other")).toBe("forward");
		expect(playbackCommand(press("F"), "button")).toBe("fullscreen");
	});

	test("leaves keys to the focused control and the browser", () => {
		expect(playbackCommand(press(" "), "button")).toBeNull();
		expect(playbackCommand(press("ArrowUp"), "slider")).toBeNull();
		expect(playbackCommand(press("f", true), "other")).toBeNull();
	});
});

describe("theaterYouTubeSrc", () => {
	test("keeps the host and turns YouTube's own controls off", () => {
		const url = new URL(
			theaterYouTubeSrc(
				"https://www.youtube-nocookie.com/embed/abc?autoplay=1",
				"https://sense.test",
			),
		);
		expect(url.host).toBe("www.youtube-nocookie.com");
		expect(url.searchParams.get("controls")).toBe("0");
		expect(url.searchParams.get("enablejsapi")).toBe("1");
		expect(url.searchParams.get("autoplay")).toBe("1");
	});
});
