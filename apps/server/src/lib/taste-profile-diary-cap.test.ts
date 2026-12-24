import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const files = [
	"./taste-matched-discovery.ts",
	"./taste-matched-discovery-tv.ts",
	"./watchlist-tonight-signals.ts",
];

describe("taste profile diary load", () => {
	test("profile queries do not cap the diary at 400", () => {
		for (const file of files) {
			const source = readFileSync(new URL(file, import.meta.url), "utf8");
			expect(source.includes(".limit(400)")).toBe(false);
		}
	});

	test("movie taste profile query scopes to movie logs", () => {
		const source = readFileSync(new URL(files[0], import.meta.url), "utf8");
		expect(source.includes("isNotNull(log.movieId)")).toBe(true);
	});
});
