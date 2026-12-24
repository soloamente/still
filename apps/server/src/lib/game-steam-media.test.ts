import { describe, expect, test } from "bun:test";
import {
	isSteamMediaUrl,
	mapSteamMedia,
	parseSteamClips,
} from "./game-steam-media";

const CLIP_BASE =
	"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1245620/extras/6e68c7bb";

describe("isSteamMediaUrl", () => {
	test("accepts https steamstatic hosts only", () => {
		expect(isSteamMediaUrl(`${CLIP_BASE}.mp4`)).toBe(true);
		expect(isSteamMediaUrl("https://video.akamai.steamstatic.com/a.m3u8")).toBe(
			true,
		);
		expect(isSteamMediaUrl("http://shared.akamai.steamstatic.com/a.mp4")).toBe(
			false,
		);
		expect(isSteamMediaUrl("https://evil.example/steamstatic.com/a.mp4")).toBe(
			false,
		);
		expect(isSteamMediaUrl("not a url")).toBe(false);
	});
});

describe("parseSteamClips", () => {
	test("pairs webm and mp4 by base and keeps order", () => {
		const html = `<img src="${CLIP_BASE}.webm?t=1"><video><source src="${CLIP_BASE}.mp4?t=1"></video>
			<img src="${CLIP_BASE}2.mp4?t=9">`;
		expect(parseSteamClips(html)).toEqual([
			{ mp4Url: `${CLIP_BASE}.mp4?t=1`, webmUrl: `${CLIP_BASE}.webm?t=1` },
			{ mp4Url: `${CLIP_BASE}2.mp4?t=9`, webmUrl: null },
		]);
	});

	test("drops webm-only clips (Safari cannot play them) and foreign hosts", () => {
		const html = `<img src="${CLIP_BASE}.webm"><img src="https://cdn.example.com/store_item_assets/steam/apps/1/extras/x.mp4">`;
		expect(parseSteamClips(html)).toEqual([]);
	});

	test("returns [] for empty or missing descriptions", () => {
		expect(parseSteamClips("")).toEqual([]);
		expect(parseSteamClips(undefined)).toEqual([]);
	});
});

describe("mapSteamMedia", () => {
	test("maps HLS trailers, clips and screenshots", () => {
		const media = mapSteamMedia({
			movies: [
				{
					id: 42,
					name: "Launch Trailer",
					thumbnail: "https://shared.akamai.steamstatic.com/m/42/movie.jpg",
					hls_h264:
						"https://video.akamai.steamstatic.com/t/42/hls_264_master.m3u8",
					highlight: true,
				},
				{
					id: 43,
					name: "No stream",
					thumbnail: "https://shared.akamai.steamstatic.com/x.jpg",
				},
			],
			screenshots: [
				{
					path_thumbnail:
						"https://shared.akamai.steamstatic.com/s1.600x338.jpg",
					path_full: "https://shared.akamai.steamstatic.com/s1.1920x1080.jpg",
				},
			],
			detailed_description: `<img src="${CLIP_BASE}.mp4">`,
		});
		expect(media.trailers).toEqual([
			{
				id: "42",
				name: "Launch Trailer",
				thumbnailUrl: "https://shared.akamai.steamstatic.com/m/42/movie.jpg",
				highlight: true,
				source: {
					kind: "hls",
					url: "https://video.akamai.steamstatic.com/t/42/hls_264_master.m3u8",
				},
			},
		]);
		expect(media.clips).toEqual([
			{ mp4Url: `${CLIP_BASE}.mp4`, webmUrl: null },
		]);
		expect(media.screens).toEqual([
			{
				thumbUrl: "https://shared.akamai.steamstatic.com/s1.600x338.jpg",
				fullUrl: "https://shared.akamai.steamstatic.com/s1.1920x1080.jpg",
			},
		]);
	});

	test("empty payload maps to empty lists", () => {
		expect(mapSteamMedia({})).toEqual({ trailers: [], clips: [], screens: [] });
	});
});
