import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";

import { waxSealArtUrl, waxSealMark } from "@/lib/wax-seal";

describe("waxSealMark", () => {
	test("uses the first letter or digit", () => {
		expect(waxSealMark("Mia")).toBe("m");
		expect(waxSealMark("  @7th_reel")).toBe("7");
	});

	test("drops accents", () => {
		expect(waxSealMark("Élodie")).toBe("e");
	});

	test("falls back to the star for other scripts and empty names", () => {
		expect(waxSealMark("Юлия")).toBe("star");
		expect(waxSealMark("")).toBe("star");
		expect(waxSealMark("🎬")).toBe("star");
	});

	test("every mark has its picture", () => {
		for (const art of [..."abcdefghijklmnopqrstuvwxyz0123456789"].concat(
			"star",
			"poured",
			"stamp",
		)) {
			const file = join(import.meta.dir, "../../public", waxSealArtUrl(art));
			expect(existsSync(file)).toBe(true);
		}
	});
});
