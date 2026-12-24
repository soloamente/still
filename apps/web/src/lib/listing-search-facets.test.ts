import { expect, test } from "bun:test";

import { listingSearchFacets } from "./listing-search-facets";

test("keeps what can be searched and drops rows without a name or id", () => {
	const facets = listingSearchFacets({
		genres: [
			{ id: 18, name: "Drama" },
			{ id: 18, name: "Drama" },
			{ name: "?" },
		],
		networks: [{ id: 174, name: "AMC", logo_path: "/amc.png" }],
		production_companies: [
			{ id: 1, name: " " },
			{ id: 2, name: "Gran Via Productions", logo_path: null },
		],
	});
	expect(facets.genres).toEqual([{ id: 18, name: "Drama" }]);
	expect(facets.networks[0]?.logoUrl).toContain("/amc.png");
	expect(facets.studios).toEqual([
		{ id: 2, name: "Gran Via Productions", logoUrl: null },
	]);
});

test("has nothing to offer without TMDb data", () => {
	expect(listingSearchFacets(null)).toEqual({
		genres: [],
		networks: [],
		studios: [],
	});
});
