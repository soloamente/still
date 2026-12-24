import { describe, expect, test } from "bun:test";

import {
	pickIgdbTitleLogoImageId,
	pickIgdbTitleLogoUrl,
} from "./game-igdb-title-logo";

describe("pickIgdbTitleLogoImageId", () => {
	test("prefers the white logo, then color", () => {
		expect(
			pickIgdbTitleLogoImageId([
				{ artwork_type: 6, image_id: "black" },
				{ artwork_type: 7, image_id: "color" },
				{ artwork_type: 5, image_id: "white" },
			]),
		).toBe("white");
		expect(
			pickIgdbTitleLogoImageId([
				{ artwork_type: 13, image_id: "historical" },
				{ artwork_type: 7, image_id: "color" },
			]),
		).toBe("color");
	});

	test("never picks the black logo or key art", () => {
		expect(
			pickIgdbTitleLogoImageId([
				{ artwork_type: 6, image_id: "black" },
				{ artwork_type: 3, image_id: "keyart" },
			]),
		).toBe(null);
	});

	test("handles missing or malformed artworks", () => {
		expect(pickIgdbTitleLogoImageId(null)).toBe(null);
		expect(pickIgdbTitleLogoImageId([])).toBe(null);
		expect(
			pickIgdbTitleLogoImageId([{ artwork_type: 5, image_id: "../x" }]),
		).toBe(null);
	});
});

describe("pickIgdbTitleLogoUrl", () => {
	test("builds a transparent PNG URL", () => {
		expect(
			pickIgdbTitleLogoUrl([{ artwork_type: 7, image_id: "ar64ej" }]),
		).toBe("https://images.igdb.com/igdb/image/upload/t_1080p/ar64ej.png");
	});
});
