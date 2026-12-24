import { describe, expect, test } from "bun:test";

import { loadPlayingArt, pickPlayingArt } from "./game-playing-art";

const wide = { width: 3840, height: 2160 };

describe("pickPlayingArt", () => {
	test("prefers wide key art without a logo, and finds the wordmark", () => {
		const art = pickPlayingArt({
			id: 1,
			artworks: [
				{ image_id: "general", artwork_type: 1, ...wide },
				{ image_id: "square", artwork_type: 2, width: 2160, height: 2160 },
				{ image_id: "withlogo", artwork_type: 3, ...wide },
				{ image_id: "keyart", artwork_type: 2, ...wide },
				{ image_id: "wordmark", artwork_type: 7, ...wide },
			],
		});
		expect(art.backdropUrl).toEndWith("/t_720p/keyart.jpg");
		expect(art.logoUrl).toEndWith("/wordmark.png");
	});

	test("never uses a logo as the picture, and falls back to a screenshot", () => {
		const art = pickPlayingArt({
			id: 1,
			artworks: [{ image_id: "wordmark", artwork_type: 5, ...wide }],
			screenshots: [{ image_id: "shot" }],
		});
		expect(art.backdropUrl).toEndWith("/shot.jpg");
	});

	test("is empty when IGDB has nothing", () => {
		expect(pickPlayingArt({ id: 1 })).toEqual({
			backdropUrl: null,
			logoUrl: null,
		});
	});
});

describe("loadPlayingArt", () => {
	test("remembers answers and asks again after a failure", async () => {
		const asked: string[] = [];
		const down = async () => null;
		expect((await loadPlayingArt([901], down)).size).toBe(0);

		const up = async (_path: string, body: string) => {
			asked.push(body);
			return [{ id: 901, screenshots: [{ image_id: "shot" }] }];
		};
		await loadPlayingArt([901], up);
		const again = await loadPlayingArt([901], up);
		expect(again.get(901)?.backdropUrl).toEndWith("/shot.jpg");
		expect(asked).toHaveLength(1);
	});
});
