import { describe, expect, test } from "bun:test";

import { adultOnlyKeywordFilter } from "./adult-only-discover";

describe("adultOnlyKeywordFilter", () => {
	test("asks for any adult keyword when no other keyword is set", () => {
		const filter = adultOnlyKeywordFilter([]);
		expect(filter.withKeywords).toBeUndefined();
		expect(filter.withAnyKeywords).toContain(198385);
		expect(filter.withAnyKeywords).toContain(155477);
	});

	test("narrows another keyword to hentai, since TMDb cannot mix AND with OR", () => {
		expect(adultOnlyKeywordFilter([210024])).toEqual({
			withKeywords: [210024, 198385],
		});
	});
});
