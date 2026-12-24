import { describe, expect, test } from "bun:test";

import { readBlurNsfwPostersPref } from "./profile-preferences";
import { buildSettingsPatch } from "./settings-values";

describe("blur NSFW posters preference", () => {
	test("is on for guests and for anyone who never chose", () => {
		expect(readBlurNsfwPostersPref(null)).toBe(true);
		expect(readBlurNsfwPostersPref({})).toBe(true);
	});

	test("only an explicit false turns it off", () => {
		expect(readBlurNsfwPostersPref({ blurNsfwPosters: false })).toBe(false);
		expect(readBlurNsfwPostersPref({ blurNsfwPosters: "no" })).toBe(true);
	});

	test("does not follow the adult content setting", () => {
		expect(readBlurNsfwPostersPref({ showAdultContent: true })).toBe(true);
		expect(buildSettingsPatch({ blurNsfwPosters: false }, null)).toEqual({
			preferences: { blurNsfwPosters: false },
		});
	});
});
