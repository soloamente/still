import { describe, expect, test } from "bun:test";
import { pickHeroSteamVideo, shouldPlayHeroClips } from "./game-hero-clips";

const ok = {
	clipCount: 3,
	reducedMotion: false,
	softwareGpu: false,
	saveData: false,
};

describe("shouldPlayHeroClips", () => {
	test("plays when clips exist and nothing opts out", () => {
		expect(shouldPlayHeroClips(ok)).toBe(true);
	});

	test.each([
		["no clips", { ...ok, clipCount: 0 }],
		["reduced motion", { ...ok, reducedMotion: true }],
		["software GPU", { ...ok, softwareGpu: true }],
		["Save-Data", { ...ok, saveData: true }],
	])("falls back to stills: %s", (_name, input) => {
		expect(shouldPlayHeroClips(input)).toBe(false);
	});
});

describe("pickHeroSteamVideo", () => {
	const hls = (url: string, highlight = false) => ({
		highlight,
		source: { kind: "hls" as const, url },
	});
	test("prefers the highlighted Steam trailer", () => {
		expect(
			pickHeroSteamVideo({
				trailers: [hls("a.m3u8"), hls("b.m3u8", true)],
				clips: [],
			}),
		).toEqual({ kind: "hls", url: "b.m3u8" });
	});
	test("skips YouTube trailers and falls back to a gameplay clip", () => {
		expect(
			pickHeroSteamVideo({
				trailers: [
					{ highlight: true, source: { kind: "youtube", videoId: "xyz" } },
				],
				clips: [{ mp4Url: "c.mp4", webmUrl: "c.webm" }],
			}),
		).toEqual({ kind: "clip", mp4Url: "c.mp4", webmUrl: "c.webm" });
	});
	test("returns null when Steam has no video", () => {
		expect(pickHeroSteamVideo({ trailers: [], clips: [] })).toBeNull();
	});
});
