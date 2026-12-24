import { describe, expect, test } from "bun:test";
import {
	isDirectGameTrailerUrl,
	youtubeVideoIdFromUrl,
} from "./game-trailer-url";

describe("youtubeVideoIdFromUrl", () => {
	test("reads a watch link, a short link, and an embed", () => {
		expect(
			youtubeVideoIdFromUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
		).toBe("dQw4w9WgXcQ");
		expect(youtubeVideoIdFromUrl("https://youtu.be/dQw4w9WgXcQ")).toBe(
			"dQw4w9WgXcQ",
		);
		expect(
			youtubeVideoIdFromUrl("https://www.youtube.com/embed/dQw4w9WgXcQ"),
		).toBe("dQw4w9WgXcQ");
	});

	test("ignores a direct file and a blank value", () => {
		expect(
			youtubeVideoIdFromUrl("https://cdn.example.com/trailer.mp4"),
		).toBeNull();
		expect(youtubeVideoIdFromUrl("  ")).toBeNull();
		expect(isDirectGameTrailerUrl("https://cdn.example.com/trailer.mp4")).toBe(
			true,
		);
	});
});

describe("isDirectGameTrailerUrl", () => {
	test("accepts Steam HLS playlists", () => {
		expect(
			isDirectGameTrailerUrl(
				"https://video.akamai.steamstatic.com/a/hls_264_master.m3u8?t=1",
			),
		).toBe(true);
	});

	test("rejects YouTube links", () => {
		expect(
			isDirectGameTrailerUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
		).toBe(false);
	});
});
