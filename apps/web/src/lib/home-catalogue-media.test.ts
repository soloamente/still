import { describe, expect, test } from "bun:test";

import { buildCatalogueMediaHref } from "./home-catalogue-media";
import { emptyHomeLobbyPersisted } from "./home-lobby-persist";

describe("buildCatalogueMediaHref", () => {
	test("films restores the movie slot and omits browse", () => {
		const href = buildCatalogueMediaHref("films", {
			...emptyHomeLobbyPersisted(),
			movies: { sort: "latest", venue: "theaters" },
		});
		expect(href).toBe("/home?sort=latest");
	});

	test("shows restores the series slot", () => {
		const href = buildCatalogueMediaHref("shows", {
			...emptyHomeLobbyPersisted(),
			tv: { sort: "popular", venue: "theaters", run: "completed" },
		});
		expect(href).toBe(
			"/home?browse=tv&sort=popular&run=completed&venue=theaters",
		);
	});

	test("an empty series slot is browse=tv", () => {
		expect(buildCatalogueMediaHref("shows", emptyHomeLobbyPersisted())).toBe(
			"/home?browse=tv",
		);
	});
});
