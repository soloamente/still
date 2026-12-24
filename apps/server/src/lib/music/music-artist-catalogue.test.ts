import { describe, expect, test } from "bun:test";
import { readAppleRelease, readAppleTracks } from "./music-apple-releases";
import {
	appleArtistFromLinks,
	isCredited,
	mergeReleases,
	pickLatest,
	type ReleaseCard,
	readAppleRows,
	releaseKey,
	shelfOf,
} from "./music-artist-catalogue";
import { isMusicId } from "./music-map";

const card = (title: string, more: Partial<ReleaseCard> = {}): ReleaseCard => ({
	id: title,
	title,
	artistName: "KID FRESINO",
	artistId: null,
	coverUrl: null,
	releaseDate: null,
	type: "Album",
	genres: [],
	listenCount: null,
	...more,
});

describe("releaseKey", () => {
	test("is the same for every edition", () => {
		expect(releaseKey("1989 (Deluxe Edition)")).toBe(releaseKey("1989"));
		expect(releaseKey("USD (feat. NENE) - Single")).toBe("usd");
	});

	test("keeps a remix and a live album apart", () => {
		expect(releaseKey("Knight (Remix)")).not.toBe(releaseKey("Knight"));
		expect(releaseKey("21(live)")).not.toBe(releaseKey("21"));
	});
});

describe("shelfOf", () => {
	test("puts each kind on its shelf", () => {
		expect(shelfOf("Album", [])).toBe("albums");
		expect(shelfOf("Album", ["Mixtape/Street"])).toBe("albums");
		expect(shelfOf("EP", [])).toBe("singles");
		expect(shelfOf("EP", ["Live"])).toBe("live");
		expect(shelfOf("Album", ["Compilation"])).toBe("other");
		expect(shelfOf("Album", ["Audiobook"])).toBeNull();
	});
});

describe("isCredited", () => {
	test("tells a shared release from a guest spot", () => {
		expect(isCredited("C.O.S.A. × KID FRESINO", "KID FRESINO")).toBe(true);
		expect(isCredited("ISSUGI, JJJ & KID FRESINO", "KID FRESINO")).toBe(true);
		expect(isCredited("STUTS", "KID FRESINO")).toBe(false);
		expect(
			isCredited("Florence and The Machine", "Florence and The Machine"),
		).toBe(true);
	});
});

describe("mergeReleases", () => {
	test("keeps the known page and only fills in what it lacks", () => {
		const merged = mergeReleases(
			[{ shelf: "albums", card: card("ai qing", { id: "mb" }) }],
			[
				{ shelf: "albums", card: card("ai qing", { coverUrl: "https://c" }) },
				{
					shelf: "singles",
					card: card("ai qing", { id: "s", type: "Single" }),
				},
			],
		);
		expect(merged.map((entry) => entry.card.id)).toEqual(["mb", "s"]);
		expect(merged[0]?.card.coverUrl).toBe("https://c");
	});

	test("matches a Japanese title to its Latin one by date", () => {
		const releaseDate = "2024-07-24";
		const merged = mergeReleases(
			[{ shelf: "albums", card: card("魔法学校", { releaseDate }) }],
			[{ shelf: "albums", card: card("Mahōgakkō", { releaseDate }) }],
		);
		expect(merged).toHaveLength(1);
	});
});

describe("readAppleRows", () => {
	const album = (
		collectionName: string,
		artistName: string,
		artistId: number,
	) => ({
		wrapperType: "collection",
		collectionId: 1,
		collectionName,
		collectionViewUrl: "https://music.apple.com/us/album/1",
		artistName,
		artistId,
		artworkUrl100: "https://is1-ssl.mzstatic.com/a.jpg/100x100bb.jpg",
		releaseDate: "2025-12-17T08:00:00Z",
	});

	test("sorts their own releases, guest spots and videos", () => {
		const video = {
			wrapperType: "track",
			kind: "music-video",
			trackId: 9,
			trackName: "Coincidence",
			trackViewUrl: "https://music.apple.com/us/music-video/9",
			previewUrl: "https://video-ssl.itunes.apple.com/9.m4v",
		};
		const { own, appearsOn, videos } = readAppleRows(
			[
				album("Salve - EP", "KID FRESINO", 5),
				album("21(live)", "KID FRESINO", 5),
				album("upright (feat. KID FRESINO) - Single", "NEI", 6),
				video,
				video,
			],
			{ id: "artist", name: "KID FRESINO" },
			5,
		);
		expect(own.map(({ shelf, card }) => [shelf, card.title])).toEqual([
			["singles", "Salve"],
			["live", "21(live)"],
		]);
		expect(own[0]?.card.coverUrl).toEndWith("/600x600bb.jpg");
		expect(own[0]?.card.artistId).toBe("artist");
		expect(appearsOn[0]?.card.artistId).toBeNull();
		expect(appearsOn.map(({ card }) => card.artistName)).toEqual(["NEI"]);
		expect(videos).toHaveLength(1);
	});
});

test("pickLatest skips what isn't out yet and compilations", () => {
	const at = (shelf: "singles" | "other", releaseDate: string) => ({
		shelf,
		card: card(releaseDate, { releaseDate }),
	});
	const latest = pickLatest(
		[
			at("singles", "2027-01-01"),
			at("other", "2026-12-01"),
			at("singles", "2026-09-18"),
		],
		"2026-12-24",
	);
	expect(latest?.releaseDate).toBe("2026-09-18");
});

test("appleArtistFromLinks reads both kinds of Apple address", () => {
	expect(
		appleArtistFromLinks(["https://music.apple.com/us/artist/x/597838190"]),
	).toBe(597838190);
	expect(
		appleArtistFromLinks(["https://itunes.apple.com/us/artist/id42"]),
	).toBe(42);
	expect(
		appleArtistFromLinks(["https://music.apple.com/us/album/1"]),
	).toBeNull();
});

describe("releases only Apple has", () => {
	test("get an id of their own, and nothing else passes for one", () => {
		const release = readAppleRelease({
			wrapperType: "collection",
			collectionId: 42,
			collectionName: "AOS - Single",
			collectionViewUrl: "https://music.apple.com/us/album/aos/42",
			releaseDate: "2024-11-29T08:00:00Z",
		});
		expect(release).toMatchObject({
			id: "apple-42",
			title: "AOS",
			type: "Single",
			releaseDate: "2024-11-29",
		});
		expect(isMusicId("apple-42")).toBe(true);
		expect(isMusicId("apple-42/x")).toBe(false);
		expect(isMusicId("apple-")).toBe(false);
	});

	test("list their songs and leave out videos", () => {
		const tracks = readAppleTracks([
			{ wrapperType: "collection", collectionId: 42 },
			{
				kind: "song",
				trackId: 7,
				trackName: "AOS",
				artistName: "KID FRESINO",
				trackNumber: 1,
				trackTimeMillis: 180_000,
			},
			{ kind: "music-video", trackId: 8, trackName: "AOS" },
		]);
		expect(tracks).toEqual([
			{
				songId: "apple-7",
				title: "AOS",
				artistName: "KID FRESINO",
				disc: 1,
				position: 1,
				lengthMs: 180_000,
			},
		]);
	});
});
