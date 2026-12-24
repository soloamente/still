import { describe, expect, test } from "bun:test";

import { planCatalogueTagSearch } from "./catalogue-tag-search-plan";
import { buildSearchDialogGenreRailItems } from "./search-dialog-featured-genres";
import {
	deriveCatalogueFilterBundle,
	parseRecentStructuredQuery,
	rankTagSuggestions,
	type SearchTag,
	serializeStructuredQuery,
} from "./search-query-tags";

const ADULT: SearchTag = { kind: "curated", slug: "adult", label: "Adult" };

function suggest(token: string, showsAdult?: boolean) {
	return rankTagSuggestions(token, [], [], "movie", [], [], showsAdult)
		.filter((row) => row.kind === "curated")
		.map((row) => row.label);
}

describe("Adult search tag", () => {
	test("is suggested only when adult content is shown", () => {
		expect(suggest("adu", true)).toEqual(["Adult"]);
		expect(suggest("nsfw", true)).toEqual(["Adult"]);
		expect(suggest("adu", false)).toEqual([]);
		expect(suggest("adu")).toEqual([]);
	});

	test("has a rail chip only when adult content is shown", () => {
		const slugs = (showsAdult: boolean) =>
			buildSearchDialogGenreRailItems([], "movie", showsAdult).flatMap(
				(item) => (item.kind === "curated" ? [item.slug] : []),
			);
		expect(slugs(true)).toEqual(["anime", "adult"]);
		expect(slugs(false)).toEqual(["anime"]);
	});

	test("asks for adult films and shows only", () => {
		const bundle = deriveCatalogueFilterBundle([ADULT], "tv");
		expect(bundle.adultOnly).toBe(true);
		const plan = planCatalogueTagSearch({
			...bundle,
			listingKind: "tv",
			q: "",
		});
		expect(plan).toMatchObject({ mode: "discover", opts: { adultOnly: true } });
	});

	test("filters games by IGDB's Erotic theme", () => {
		expect(deriveCatalogueFilterBundle([ADULT], "game").gameFacets).toEqual([
			"theme:Erotic",
		]);
	});

	test("survives a committed search, while the plain word stays text", () => {
		const raw = serializeStructuredQuery([ADULT], "nurse");
		expect(parseRecentStructuredQuery(raw, [])).toEqual({
			tags: [ADULT],
			freeText: "nurse",
		});
		expect(parseRecentStructuredQuery("adult", [])).toEqual({
			tags: [],
			freeText: "adult",
		});
	});
});
