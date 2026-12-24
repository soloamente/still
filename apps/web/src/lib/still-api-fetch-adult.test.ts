import { afterEach, describe, expect, mock, test } from "bun:test";

import {
	fetchMoviesDiscover,
	fetchMoviesSearch,
	fetchTvDiscover,
} from "./still-api-fetch";

const realFetch = globalThis.fetch;

function recordUrls(): URL[] {
	const urls: URL[] = [];
	globalThis.fetch = mock(async (input: RequestInfo | URL) => {
		urls.push(new URL(String(input)));
		return Response.json({ results: [] });
	}) as unknown as typeof fetch;
	return urls;
}

afterEach(() => {
	globalThis.fetch = realFetch;
});

describe("Adult search tag requests", () => {
	test("films and shows ask the server for adult titles only", async () => {
		const urls = recordUrls();
		await fetchMoviesDiscover(1, { adultOnly: true });
		await fetchTvDiscover(1, { adultOnly: true });
		expect(urls.map((url) => url.searchParams.get("adult"))).toEqual([
			"only",
			"only",
		]);
	});

	test("other requests stay as they were", async () => {
		const urls = recordUrls();
		await fetchMoviesDiscover(1, {});
		await fetchMoviesSearch("dune");
		expect(urls.every((url) => !url.searchParams.has("adult"))).toBe(true);
	});
});
