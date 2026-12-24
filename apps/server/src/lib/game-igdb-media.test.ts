import { describe, expect, test } from "bun:test";
import { IGDB_MEDIA_FIELDS, mapIgdbMedia } from "./game-igdb-media";

describe("mapIgdbMedia", () => {
	test("maps YouTube videos and screenshots", () => {
		expect(
			mapIgdbMedia({
				videos: [
					{ id: 7, name: "Reveal", video_id: "dQw4w9WgXcQ" },
					{ id: 8, video_id: "bad id!" },
				],
				screenshots: [{ image_id: "sc5abc" }],
			}),
		).toEqual({
			trailers: [
				{
					id: "igdb-7",
					name: "Reveal",
					thumbnailUrl: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
					highlight: true,
					source: { kind: "youtube", videoId: "dQw4w9WgXcQ" },
				},
			],
			clips: [],
			screens: [
				{
					thumbUrl:
						"https://images.igdb.com/igdb/image/upload/t_screenshot_med/sc5abc.jpg",
					fullUrl:
						"https://images.igdb.com/igdb/image/upload/t_1080p/sc5abc.jpg",
				},
			],
		});
	});

	test("asks IGDB for the fields it maps", () => {
		expect(IGDB_MEDIA_FIELDS).toBe(
			"videos.name,videos.video_id,screenshots.image_id",
		);
	});
});
