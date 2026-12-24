import { describe, expect, test } from "bun:test";
import { appleAlbums, appleSongs, namedArtist } from "./music-apple-search";
import type { SongCard } from "./music-map";
import {
	holdsWords,
	keepMatching,
	luceneWords,
	searchWords,
	typedArtist,
} from "./music-names";
import type { ItunesRow } from "./music-previews";
import { mergeCards, rankCards } from "./music-search";

const ID = "b1392450-e666-3926-a536-22c65f834433";

const song = (more: Partial<SongCard>): SongCard => ({
	id: "apple-1",
	title: "Gone",
	artistName: "Hakushi Hasegawa",
	artistId: null,
	albumId: null,
	albumTitle: null,
	coverUrl: null,
	lengthMs: null,
	...more,
});

const row: ItunesRow = {
	wrapperType: "track",
	kind: "song",
	artistId: 5,
	artistName: "KID FRESINO",
	trackId: 1,
	trackName: "USD (feat. NENE)",
	collectionId: 2,
	collectionName: "USD (feat. NENE) - Single",
	collectionViewUrl: "https://music.apple.com/us/album/usd/2",
};

describe("typed words", () => {
	test("leave out what joins a title to its artists", () => {
		const query = "gone by hakushi hasegawa and kid fresino";
		expect(searchWords(query)).toEqual([
			"gone",
			"hakushi",
			"hasegawa",
			"kid",
			"fresino",
		]);
		expect(typedArtist(query)).toBe("hakushi hasegawa");
		expect(typedArtist("stand by me")).toBe("me");
		expect(typedArtist("nights frank ocean")).toBeNull();
	});

	test("stay when they are all there is", () => {
		expect(searchWords("X")).toEqual(["x"]);
	});

	test("match without accents and signs", () => {
		expect(holdsWords(["runnin", "beyonce"], "Runnin’", "Beyoncé")).toBe(true);
	});

	test("can't carry search commands to MusicBrainz", () => {
		expect(luceneWords('a) OR arid:"1" AND igor')).toBe(
			"a AND or AND arid AND 1 AND (igor OR igor*)",
		);
	});
});

describe("keepMatching", () => {
	const parts = (entry: SongCard) => [entry.title, entry.artistName];

	test("forgives a wrong letter only when nothing matches", () => {
		const lamar = song({ title: "Alright", artistName: "Kendrick Lamar" });
		const other = song({ title: "Everlong", artistName: "Foo Fighters" });
		expect(keepMatching([lamar, other], "kendric lamarr", parts)).toEqual([
			lamar,
		]);
		expect(keepMatching([other], "runnin shot", parts)).toEqual([]);
	});
});

describe("mergeCards", () => {
	test("keeps the MusicBrainz id, the place and the picture", () => {
		const merged = mergeCards([
			song({ coverUrl: "cover" }),
			song({ id: "apple-9", title: "Doku" }),
			song({ id: ID }),
		]);
		expect(merged.map(({ id }) => id)).toEqual([ID, "apple-9"]);
		expect(merged[0]?.coverUrl).toBe("cover");
	});

	test("keeps a remix and a live take apart", () => {
		expect(
			mergeCards([
				song({}),
				song({ id: "apple-2", title: "Gone (Remix)" }),
				song({ id: "apple-3", title: "Gone [live]" }),
			]),
		).toHaveLength(3);
	});
});

test("rankCards puts what was typed in full first", () => {
	const cards = [song({ id: "a", title: "Gone Girl" }), song({ id: "b" })];
	expect(rankCards(cards, "gone", new Map())[0]?.id).toBe("b");
});

describe("Apple's rows", () => {
	test("name the artist only when the whole name was typed", () => {
		expect(namedArtist([row], "usd kid fresino")).toBe(5);
		expect(namedArtist([row], "usd kid")).toBeNull();
	});

	test("give the song, and the album it stands for", () => {
		expect(appleSongs([row])[0]).toMatchObject({
			id: "apple-1",
			albumId: "apple-2",
		});
		expect(appleAlbums([row], ["usd"])[0]).toMatchObject({
			id: "apple-2",
			type: "Single",
		});
		expect(appleAlbums([row], ["other"])).toEqual([]);
	});
});
