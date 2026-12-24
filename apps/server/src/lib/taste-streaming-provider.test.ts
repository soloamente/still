import { describe, expect, test } from "bun:test";

import type { TasteMatchMovie } from "./taste-matched-discovery";
import {
	streamingProvidersByTitle,
	withStreamingProviders,
} from "./taste-streaming-provider";

const netflix = {
	provider_id: 8,
	provider_name: "Netflix",
	logo_path: "/netflix.jpg",
};
const mubi = { provider_id: 11, provider_name: "MUBI" };

describe("streamingProvidersByTitle", () => {
	test("keeps one service per title", () => {
		const providers = streamingProvidersByTitle([
			{ tmdbId: 1, region: "IT", flatrate: [mubi, netflix] },
			{ tmdbId: 2, region: "IT", flatrate: [mubi] },
		]);
		expect(providers.get(1)).toEqual({
			providerName: "Netflix",
			logoPath: "/netflix.jpg",
		});
		expect(providers.get(2)).toEqual({ providerName: "MUBI", logoPath: null });
	});

	test("says nothing without a chosen region or a subscription", () => {
		const providers = streamingProvidersByTitle([
			{ tmdbId: 1, region: null, flatrate: [netflix] },
			{ tmdbId: 2, region: "ALL", flatrate: [netflix] },
			{ tmdbId: 3, region: "IT", flatrate: null },
			{ tmdbId: 4, region: "IT", flatrate: [] },
		]);
		expect(providers.size).toBe(0);
	});
});

test("withStreamingProviders leaves other titles alone", () => {
	const row = (tmdbId: number): TasteMatchMovie => ({
		tmdbId,
		title: `Film ${tmdbId}`,
		posterPath: null,
		year: 2020,
	});
	const provider = { providerName: "Netflix", logoPath: null };
	expect(
		withStreamingProviders([row(1), row(2)], new Map([[2, provider]])),
	).toEqual([row(1), { ...row(2), streamingProvider: provider }]);
});
