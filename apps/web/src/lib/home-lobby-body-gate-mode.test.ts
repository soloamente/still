import { describe, expect, test } from "bun:test";

import {
	keepsCatalogueFilterRowMounted,
	resolveLobbyBodyGateMode,
} from "@/lib/home-lobby-body-gate-mode";

describe("resolveLobbyBodyGateMode", () => {
	test("settled when client and server agree on community", () => {
		expect(
			resolveLobbyBodyGateMode({
				activeBrowse: "community",
				clientUrlBrowse: "community",
				serverBrowse: "community",
			}),
		).toBe("settled");
	});

	test("community-pending during optimistic tap to community", () => {
		expect(
			resolveLobbyBodyGateMode({
				activeBrowse: "community",
				clientUrlBrowse: "movies",
				serverBrowse: "movies",
			}),
		).toBe("community-pending");
	});

	test("tmdb-pending during optimistic tap away from community", () => {
		expect(
			resolveLobbyBodyGateMode({
				activeBrowse: "movies",
				clientUrlBrowse: "community",
				serverBrowse: "community",
			}),
		).toBe("tmdb-pending");
	});

	test("community-pending when client URL is community but RSC rendered movies", () => {
		expect(
			resolveLobbyBodyGateMode({
				activeBrowse: "community",
				clientUrlBrowse: "community",
				serverBrowse: "movies",
			}),
		).toBe("community-pending");
	});

	test("tmdb-pending when client URL is movies but RSC rendered community", () => {
		expect(
			resolveLobbyBodyGateMode({
				activeBrowse: "movies",
				clientUrlBrowse: "movies",
				serverBrowse: "community",
			}),
		).toBe("tmdb-pending");
	});

	test("films to shows keeps the catalogue filter row mounted", () => {
		expect(
			keepsCatalogueFilterRowMounted({
				activeBrowse: "tv",
				clientUrlBrowse: "movies",
				serverBrowse: "movies",
			}),
		).toBe(true);
		expect(
			keepsCatalogueFilterRowMounted({
				activeBrowse: "tv",
				clientUrlBrowse: "tv",
				serverBrowse: "movies",
			}),
		).toBe(true);
	});

	test("shows to films keeps the catalogue filter row mounted", () => {
		expect(
			keepsCatalogueFilterRowMounted({
				activeBrowse: "movies",
				clientUrlBrowse: "tv",
				serverBrowse: "tv",
			}),
		).toBe(true);
	});

	test("community transitions do not keep a catalogue filter row", () => {
		expect(
			keepsCatalogueFilterRowMounted({
				activeBrowse: "community",
				clientUrlBrowse: "movies",
				serverBrowse: "movies",
			}),
		).toBe(false);
		expect(
			keepsCatalogueFilterRowMounted({
				activeBrowse: "movies",
				clientUrlBrowse: "community",
				serverBrowse: "community",
			}),
		).toBe(false);
	});

	test("settled during sort or venue change on the same browse branch", () => {
		expect(
			resolveLobbyBodyGateMode({
				activeBrowse: "movies",
				clientUrlBrowse: "movies",
				serverBrowse: "movies",
			}),
		).toBe("settled");
		expect(
			resolveLobbyBodyGateMode({
				activeBrowse: "tv",
				clientUrlBrowse: "tv",
				serverBrowse: "tv",
			}),
		).toBe("settled");
	});
});
