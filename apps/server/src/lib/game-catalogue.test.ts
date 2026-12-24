import { describe, expect, test } from "bun:test";
import {
	buildIgdbCatalogueQuery,
	buildIgdbGameNameMatchQuery,
	buildIgdbGameSearchQuery,
	buildIgdbGameStudioQuery,
	buildIgdbGamesByIdsQuery,
	buildIgdbPopScoreQuery,
	isEsrbAdultsOnly,
	isPopScoreCatalogueGame,
	recentPopScore,
	sortGames,
} from "./game-catalogue";

const now = new Date("2026-11-12T00:00:00.000Z");

describe("isEsrbAdultsOnly", () => {
	test("ESRB AO is adults-only", () => {
		expect(isEsrbAdultsOnly([{ board: "ESRB", label: "AO" }])).toBe(true);
	});

	test("Mature and PEGI 18 stay visible", () => {
		expect(isEsrbAdultsOnly([{ board: "ESRB", label: "M" }])).toBe(false);
		expect(isEsrbAdultsOnly([{ board: "PEGI", label: "18" }])).toBe(false);
	});
});

describe("sortGames", () => {
	const rows = [
		{ igdbId: 1, popularity: 10, releaseDate: "2026-12-01" },
		{ igdbId: 2, popularity: 50, releaseDate: "2020-01-01" },
		{ igdbId: 3, popularity: 5, releaseDate: "2026-11-01" },
	];

	test("popular is highest popularity first", () => {
		expect(sortGames("popular", rows, now).map((row) => row.igdbId)).toEqual([
			2, 1, 3,
		]);
	});

	test("latest drops unreleased games and puts the newest first", () => {
		expect(sortGames("latest", rows, now).map((row) => row.igdbId)).toEqual([
			3, 2,
		]);
	});

	test("upcoming keeps future dates, soonest first", () => {
		expect(sortGames("upcoming", rows, now).map((row) => row.igdbId)).toEqual([
			1,
		]);
	});
});

describe("buildIgdbPopScoreQuery", () => {
	test("popular is IGDB visit PopScore, paged by offset", () => {
		expect(buildIgdbPopScoreQuery({ limit: 24 })).toBe(
			"fields game_id,value; sort value desc; limit 24; offset 0; where popularity_type = 1;",
		);
		expect(buildIgdbPopScoreQuery({ limit: 24, offset: 24 })).toContain(
			"offset 24;",
		);
		expect(buildIgdbPopScoreQuery({ limit: 24 })).not.toContain(
			"total_rating_count",
		);
	});

	test("id lookup does not re-sort the visit list", () => {
		expect(
			buildIgdbGamesByIdsQuery({ fields: "name", ids: [405460, 416015] }),
		).toBe("fields name; where id = (405460,416015); limit 2;");
	});
});

describe("recentPopScore", () => {
	const nowSeconds = Math.floor(now.getTime() / 1000);
	const year = 365.25 * 24 * 60 * 60;

	test("a game out this month beats an evergreen page with triple the visits", () => {
		const fresh = recentPopScore({
			visits: 0.002,
			releasedAtSeconds: nowSeconds - 10 * 24 * 60 * 60,
			nowSeconds,
		});
		const evergreen = recentPopScore({
			visits: 0.006,
			releasedAtSeconds: nowSeconds - 20 * year,
			nowSeconds,
		});
		expect(fresh).toBeGreaterThan(evergreen);
	});

	test("an unreleased title and a missing date stay behind a current release", () => {
		const current = recentPopScore({
			visits: 0.002,
			releasedAtSeconds: nowSeconds - 24 * 60 * 60,
			nowSeconds,
		});
		const upcoming = recentPopScore({
			visits: 0.002,
			releasedAtSeconds: nowSeconds + 7 * 24 * 60 * 60,
			nowSeconds,
		});
		const undated = recentPopScore({
			visits: 0.002,
			releasedAtSeconds: null,
			nowSeconds,
		});
		expect(current).toBeGreaterThan(upcoming);
		expect(upcoming).toBeGreaterThan(undated);
	});
});

describe("buildIgdbGameNameMatchQuery", () => {
	test("matches the title anywhere in the name, playable types only, best-known first", () => {
		expect(
			buildIgdbGameNameMatchQuery({
				fields: "name",
				q: 'Until "Then"',
				limit: 20,
				offset: 0,
			}),
		).toBe(
			'fields name; where game_type = (0,2,4,6,7,8,9,10,11) & name ~ *"Until \\"Then\\""*; sort total_rating_count desc; limit 20; offset 0;',
		);
	});
});

describe("isPopScoreCatalogueGame", () => {
	test("keeps the remake Zelda entry and drops ports and erotic themes", () => {
		expect(isPopScoreCatalogueGame({ gameType: "Remake", themes: [] })).toBe(
			true,
		);
		expect(
			isPopScoreCatalogueGame({ gameType: "Main Game", themes: ["Action"] }),
		).toBe(true);
		expect(isPopScoreCatalogueGame({ gameType: "Remaster", themes: [] })).toBe(
			true,
		);
		expect(isPopScoreCatalogueGame({ gameType: "Port", themes: [] })).toBe(
			false,
		);
		expect(
			isPopScoreCatalogueGame({ gameType: "Main Game", themes: ["Erotic"] }),
		).toBe(false);
		expect(isPopScoreCatalogueGame({ gameType: null, themes: [] })).toBe(false);
	});

	test("keeps standalone expansions and expanded games, drops DLC items and bundles", () => {
		for (const gameType of [
			"Standalone Expansion",
			"Expanded Game",
			"Expansion",
			"Episode",
		]) {
			expect(isPopScoreCatalogueGame({ gameType, themes: [] })).toBe(true);
		}
		for (const gameType of ["DLC", "Bundle", "Mod", "Update", "Pack / Addon"]) {
			expect(isPopScoreCatalogueGame({ gameType, themes: [] })).toBe(false);
		}
	});
});

describe("buildIgdbCatalogueQuery", () => {
	const fields = "name,total_rating_count";

	test("latest and upcoming split on the release instant", () => {
		expect(
			buildIgdbCatalogueQuery({
				slice: "latest",
				fields,
				nowSeconds: 100,
				limit: 24,
			}),
		).toContain("first_release_date <= 100; sort first_release_date desc;");
		expect(
			buildIgdbCatalogueQuery({
				slice: "upcoming",
				fields,
				nowSeconds: 100,
				limit: 24,
			}),
		).toContain("first_release_date > 100; sort first_release_date asc;");
	});

	test("offset and platform continue the latest list", () => {
		const query = buildIgdbCatalogueQuery({
			slice: "latest",
			fields,
			nowSeconds: 100,
			limit: 24,
			offset: 24,
			platform: "playstation",
		});
		expect(query).toContain("offset 24;");
		expect(query).toContain('platforms.platform_family.name = "PlayStation"');
		expect(query).toContain("sort first_release_date desc;");
	});
});

describe("buildIgdbGameSearchQuery", () => {
	test("searches main games and keeps the page window", () => {
		expect(
			buildIgdbGameSearchQuery({
				fields: "name",
				q: 'Portal "2"',
				limit: 20,
				offset: 20,
			}),
		).toBe(
			'search "Portal \\"2\\""; fields name; where game_type = (0,2,4,6,7,8,9,10,11); limit 20; offset 20;',
		);
	});
});

describe("buildIgdbGameStudioQuery", () => {
	test("lists a company's main games by rating count", () => {
		expect(
			buildIgdbGameStudioQuery({
				fields: "name",
				companyId: 70,
				limit: 24,
			}),
		).toBe(
			"fields name; where game_type = (0,2,4,6,7,8,9,10,11) & involved_companies.company = 70; sort total_rating_count desc; limit 24; offset 0;",
		);
	});

	test("keeps the company clause on a title search", () => {
		expect(
			buildIgdbGameStudioQuery({
				fields: "name",
				companyId: 70.9,
				limit: 10,
				offset: 10,
				q: 'Zelda "BotW"',
			}),
		).toBe(
			'search "Zelda \\"BotW\\""; fields name; where game_type = (0,2,4,6,7,8,9,10,11) & involved_companies.company = 70; limit 10; offset 10;',
		);
	});
});
