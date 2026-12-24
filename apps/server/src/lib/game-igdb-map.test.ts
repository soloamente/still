import { describe, expect, test } from "bun:test";
import { mapIgdbGame } from "./game-igdb-map";

const fullIgdbFixture = {
	id: 1942,
	name: "Test Game",
	first_release_date: 1_577_836_800,
	summary: "A fixture summary.",
	cover: { image_id: "co1234" },
	popularity: 42.5,
	platforms: [
		{ platform: { id: 6, platform_family: null } },
		{ platform: { id: 48, platform_family: { name: "PlayStation" } } },
	],
	involved_companies: [
		{ company: { name: "Fixture Dev" }, developer: true, publisher: false },
		{ company: { name: "Fixture Pub" }, developer: false, publisher: true },
	],
	age_ratings: [
		{ organization: { name: "ESRB" }, rating_category: { rating: "AO" } },
	],
	time_to_beat: {
		hastily: 3600,
		normally: 7200,
		completely: 18_000,
	},
};

describe("mapIgdbGame", () => {
	test("maps catalogue columns and time-to-beat hours", () => {
		const { columns, detailPayload } = mapIgdbGame(fullIgdbFixture);

		expect(columns).toMatchObject({
			igdbId: 1942,
			title: "Test Game",
			year: 2020,
			summary: "A fixture summary.",
			coverUrl:
				"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co1234.jpg",
			popularity: 42.5,
			adultsOnly: true,
			platforms: ["pc", "playstation"],
			developer: "Fixture Dev",
			publisher: "Fixture Pub",
			browseable: true,
		});

		expect(detailPayload.timeToBeat).toEqual({
			mainStory: 1,
			mainAndExtras: 2,
			completionist: 5,
		});
	});

	test("omits a missing time-to-beat tier", () => {
		const { detailPayload } = mapIgdbGame({
			...fullIgdbFixture,
			time_to_beat: { hastily: 3600, completely: 18_000 },
		});

		expect(detailPayload.timeToBeat).toEqual({
			mainStory: 1,
			completionist: 5,
		});
		expect(detailPayload.timeToBeat).not.toHaveProperty("mainAndExtras");
	});

	test("maps genres and studio logos, publisher first", () => {
		const { columns, detailPayload } = mapIgdbGame({
			...fullIgdbFixture,
			genres: [
				{ name: "Shooter" },
				{ name: "  " },
				{ name: "Shooter" },
				{ name: "Simulation" },
			],
			involved_companies: [
				{
					company: { name: "Fixture Dev", logo: { image_id: "devlogo" } },
					developer: true,
				},
				{
					company: { name: "Fixture Pub", logo: { image_id: "publogo" } },
					publisher: true,
				},
			],
		});

		expect(detailPayload.genres).toEqual(["Shooter", "Simulation"]);
		expect(detailPayload.studios).toEqual([
			{
				name: "Fixture Pub",
				logoUrl:
					"https://images.igdb.com/igdb/image/upload/t_logo_med/publogo.png",
			},
			{
				name: "Fixture Dev",
				logoUrl:
					"https://images.igdb.com/igdb/image/upload/t_logo_med/devlogo.png",
			},
		]);
		expect(columns.developer).toBe("Fixture Dev");
		expect(columns.publisher).toBe("Fixture Pub");
	});

	test("stores empty genres when IGDB omits them and keeps nameless logos null", () => {
		const { detailPayload } = mapIgdbGame(fullIgdbFixture);

		expect(detailPayload.genres).toEqual([]);
		expect(detailPayload.studios).toEqual([
			{ name: "Fixture Pub", logoUrl: null },
			{ name: "Fixture Dev", logoUrl: null },
		]);
	});

	test("editions with version_parent are not browseable", () => {
		const { columns } = mapIgdbGame({
			...fullIgdbFixture,
			version_parent: 100,
		});

		expect(columns.browseable).toBe(false);
	});

	test("reads current IGDB platform objects and rating counts", () => {
		const { columns } = mapIgdbGame({
			id: 1020,
			name: "Grand Theft Auto V",
			total_rating_count: 6057,
			platforms: [
				{ id: 6, platform_family: null },
				{ id: 48, platform_family: { name: "PlayStation" } },
			],
		});

		expect(columns.popularity).toBe(6057);
		expect(columns.platforms).toEqual(["pc", "playstation"]);
	});
});
