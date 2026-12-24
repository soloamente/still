import { describe, expect, test } from "bun:test";

import { BoundedTtlCache } from "./bounded-ttl-cache";
import { createAirTimesReader, parseAirTimeIds } from "./tv-air-times";

const newCache = () =>
	new BoundedTtlCache<import("./tv-air-times").TvAirTime>(1000, 50);

const show = {
	number_of_seasons: 5,
	next_episode_to_air: {
		id: 1,
		name: "Next",
		season_number: 5,
		episode_number: 3,
		air_date: "2026-12-24",
		still_path: null,
	},
};

describe("parseAirTimeIds", () => {
	test("keeps whole positive ids once, one page at most", () => {
		expect(parseAirTimeIds("7,7,x,-2,1.5,,9")).toEqual([7, 9]);
		expect(parseAirTimeIds(undefined)).toEqual([]);
		const many = Array.from({ length: 40 }, (_, i) => i + 1).join(",");
		expect(parseAirTimeIds(many)).toHaveLength(20);
	});
});

describe("createAirTimesReader", () => {
	test("returns the next episode and season count, reading each show once", async () => {
		const asked: number[] = [];
		const read = createAirTimesReader(async (id) => {
			asked.push(id);
			return show;
		}, newCache());

		await read([1]);
		expect(await read([1])).toEqual({
			"1": {
				next: { season: 5, episode: 3, airDate: "2026-12-24" },
				seasons: 5,
			},
		});
		expect(asked).toEqual([1]);
	});

	test("leaves out a show that fails and asks again next time", async () => {
		let isDown = true;
		const read = createAirTimesReader(async (id) => {
			if (id === 2 && isDown) throw new Error("TMDb 500");
			return {};
		}, newCache());

		expect(Object.keys(await read([1, 2, 3]))).toEqual(["1", "3"]);
		isDown = false;
		expect(await read([2])).toEqual({ "2": { next: null, seasons: null } });
	});
});
