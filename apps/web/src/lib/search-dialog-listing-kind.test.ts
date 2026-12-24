import { describe, expect, test } from "bun:test";

import {
	cycleSearchListingKind,
	searchDialogCatalogueKind,
	searchDialogListingKindLabel,
} from "./search-dialog-listing-kind";

describe("cycleSearchListingKind", () => {
	test("cycles movie → tv → people → game → music → movie", () => {
		expect(cycleSearchListingKind("movie")).toBe("tv");
		expect(cycleSearchListingKind("tv")).toBe("people");
		expect(cycleSearchListingKind("people")).toBe("game");
		expect(cycleSearchListingKind("game")).toBe("music");
		expect(cycleSearchListingKind("music")).toBe("movie");
	});
});

describe("searchDialogListingKindLabel", () => {
	test("labels each mode", () => {
		expect(searchDialogListingKindLabel("movie")).toBe("Movies");
		expect(searchDialogListingKindLabel("tv")).toBe("Shows");
		expect(searchDialogListingKindLabel("people")).toBe("People");
		expect(searchDialogListingKindLabel("game")).toBe("Games");
		expect(searchDialogListingKindLabel("music")).toBe("Music");
	});
});

describe("searchDialogCatalogueKind", () => {
	test("keeps film and TV filters on movies and shows", () => {
		expect(searchDialogCatalogueKind("people")).toBe("movie");
		expect(searchDialogCatalogueKind("game")).toBe("movie");
		expect(searchDialogCatalogueKind("tv")).toBe("tv");
		expect(searchDialogCatalogueKind("movie")).toBe("movie");
	});
});
