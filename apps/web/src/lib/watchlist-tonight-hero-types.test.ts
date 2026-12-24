import { describe, expect, test } from "bun:test";

import type { WatchlistLobbyRowWithListing } from "./watchlist-lobby-order";
import {
	tonightEyebrow,
	visibleTonightPicks,
	watchlistRowToTonightHeroPick,
} from "./watchlist-tonight-hero-types";

function row(
	kind: "movie" | "tv",
	tmdbId: number,
	extra: Partial<WatchlistLobbyRowWithListing> = {},
): WatchlistLobbyRowWithListing {
	const listing = {
		tmdbId,
		title: "Title",
		posterPath: "/p.jpg",
		backdropPath: "/b.jpg",
		year: 2020,
		genres: ["Drama"],
	};
	return {
		item: { addedAt: "", movieId: null, tvId: null },
		movie: kind === "movie" ? listing : null,
		tv: kind === "tv" ? listing : null,
		...extra,
	} as WatchlistLobbyRowWithListing;
}

const film = watchlistRowToTonightHeroPick(row("movie", 5));
const show = watchlistRowToTonightHeroPick(row("tv", 5));

describe("watch tonight cards", () => {
	test("a film and a show with the same TMDb id are different cards", () => {
		expect(film.card.id).not.toBe(show.card.id);
		expect(film.card.href).toBe("/movies/5");
		expect(show.card.href).toBe("/tv/5");
	});

	test("wide art, year and genres reach the card", () => {
		expect(film.card.art?.small).toContain("/b.jpg");
		expect(film.card.facts).toEqual(["2020", "Drama"]);
	});

	test("logged titles leave, and titles put off come back when none are left", () => {
		const other = watchlistRowToTonightHeroPick(row("movie", 9));
		const pool = [film, other];
		expect(visibleTonightPicks(pool, [], [5])).toEqual([other]);
		expect(visibleTonightPicks(pool, [], [5, 9])).toEqual(pool);
		expect(visibleTonightPicks(pool, [9], [5])).toEqual([film]);
	});

	test("the eyebrow leaves the service to the facts line", () => {
		const available = {
			...film,
			tonightReason: "Now on Netflix",
			tonightReasonKind: "available" as const,
		};
		const friend = {
			...film,
			tonightReason: "Maya recommended",
			tonightReasonKind: "friend" as const,
		};
		expect(tonightEyebrow(available, true)).toBe("Watch tonight");
		expect(tonightEyebrow(available, false)).toBeNull();
		expect(tonightEyebrow(friend, true)).toBe(
			"Watch tonight · Maya recommended",
		);
	});
});
