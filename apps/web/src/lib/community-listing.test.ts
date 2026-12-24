import { describe, expect, test } from "bun:test";

import { memberWrittenNote, toCommunityListing } from "./community-listing";

describe("toCommunityListing", () => {
	test("keeps a film and a show with the same TMDb id apart", () => {
		const row = { tmdbId: 7, title: "Seven", posterPath: "/p.jpg" };

		const film = toCommunityListing({ movie: row });
		const show = toCommunityListing({ tv: row });

		expect(film?.key).toBe("movie:7");
		expect(film?.href).toBe("/movies/7");
		expect(show?.key).toBe("tv:7");
		expect(show?.href).toBe("/tv/7");
	});

	test("links a game to its page and uses its cover as the still", () => {
		const cover =
			"https://images.igdb.com/igdb/image/upload/t_cover_big/abc.jpg";

		const game = toCommunityListing({
			game: { igdbId: 12, title: "Outer Wilds", coverUrl: cover },
		});

		expect(game?.href).toBe("/games/12");
		expect(game?.stillUrl).toContain("/t_1080p/abc.jpg");
	});

	test("returns null when the title is gone", () => {
		expect(toCommunityListing({ movie: null, tv: null })).toBeNull();
	});
});

describe("memberWrittenNote", () => {
	test("drops the text an import leaves behind", () => {
		expect(memberWrittenNote("Imported from Letterboxd")).toBeNull();
		expect(
			memberWrittenNote("Imported from Letterboxd (https://boxd.it/2ab2)"),
		).toBeNull();
		expect(
			memberWrittenNote("Imported from Anilist (completed, media #21)"),
		).toBeNull();
		expect(memberWrittenNote("  ")).toBeNull();
	});

	test("keeps what someone wrote, even about an import", () => {
		expect(memberWrittenNote("Imported from Letterboxd, still love it")).toBe(
			"Imported from Letterboxd, still love it",
		);
	});
});
