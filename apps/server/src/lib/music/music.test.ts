import { describe, expect, test } from "bun:test";
import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { connectCookie, isConnectStateValid } from "./connect-state";
import { toLogoFiles } from "./music-album-logos";
import { pickBanner, pickLogo } from "./music-artist-about";
import {
	mapFreshRelease,
	mapSitewideAlbum,
	rankByListeners,
} from "./music-catalogue";
import { type MbEvent, toArtistEvents } from "./music-events";
import { parseMusicFacet } from "./music-facets";
import { isInGenreFamily } from "./music-genres";
import {
	type AlbumCard,
	coverUrlFromArchive,
	isMbid,
	isSameAlbum,
	limitPerArtist,
	luceneEscape,
	mapReleaseTracks,
	markRepeats,
	normalizeTitle,
	streamingLinks,
	topGenres,
} from "./music-map";
import { isSameSong } from "./music-names";
import { FIRST_SLOT, isFreshPlay, pickRotation, playSlot } from "./music-plays";
import { appleAlbumFromLinks, matchPreviews } from "./music-previews";
import { isAlbumDetailStale } from "./music-repository";
import {
	albumsFromSongs,
	artistsFromSongs,
	rankArtists,
	searchRank,
} from "./music-search";
import { matchSyncedSongs, pickArtistSongs } from "./music-synced-favorites";
import { logWeight, pickAlbums, readTaste } from "./music-taste";
import { pickTopSongs } from "./music-top-songs";
import { canSeeListening } from "./profile-listening";
import { createAppleDeveloperToken } from "./provider-apple";
import { mapLastfmTrack, signLastfm } from "./provider-lastfm";
import { mapLbListen } from "./provider-listenbrainz";
import {
	mapSpotifyTrack,
	spotifyPauseMs,
	spotifyRedirectUri,
} from "./provider-spotify";
import { openToken, sealToken } from "./token-box";

const ID_A = "b1392450-e666-3926-a536-22c65f834433";
const ID_B = "07aab296-9a40-42a9-8d1f-6b06aa032e8a";
const SECRET = "a-test-secret-that-is-long-enough-123";

const card = (id: string, artistId: string): AlbumCard => ({
	id,
	title: id,
	artistName: artistId,
	artistId,
	coverUrl: null,
	releaseDate: null,
	type: null,
	genres: [],
	listenCount: null,
});

const tasteCard = (id: string, artistName: string, genres: string[]) =>
	({
		id,
		title: id,
		artistName,
		artistId: null,
		coverUrl: "https://coverartarchive.org/x",
		releaseDate: null,
		type: "Album",
		genres,
		listenCount: 10,
	}) satisfies AlbumCard;

describe("the song that is playing", () => {
	const song = (title: string) => ({ title, artistName: "Mitski" });

	test("matches past guests and edition notes", () => {
		expect(isSameSong(song("Heat (feat. X)"), song("Heat"))).toBe(true);
		expect(isSameSong(song("Heat - 2011 Remaster"), song("Heat"))).toBe(true);
	});

	test("a remix or a live take is another song", () => {
		expect(isSameSong(song("Nobody (Remix)"), song("Nobody"))).toBe(false);
		expect(isSameSong(song("Nobody (Live)"), song("Nobody"))).toBe(false);
		expect(isSameSong(song("Live Forever"), song("Live Forever"))).toBe(true);
	});
});

describe("albums for one person", () => {
	const pool = [
		tasteCard("more", "Loved", ["shoegaze", "rock"]),
		tasteCard("near", "Someone", ["shoegaze", "rock"]),
		tasteCard("far", "Other", ["trap"]),
		tasteCard("bad", "Another", ["metal"]),
		tasteCard("mine", "Loved", ["shoegaze"]),
	];
	const signal = (artistName: string, genres: string[], weight: number) => ({
		artistName,
		artistId: null,
		genres,
		weight,
	});
	const pick = (signals: ReturnType<typeof signal>[]) =>
		pickAlbums({
			pool,
			taste: readTaste(signals, pool),
			isKnown: (card) => card.id === "mine",
			seed: "day",
			limit: 10,
		});

	test("follows a loved artist, then their genre, and says why", () => {
		const picks = pick([signal("Loved", ["shoegaze"], 3)]);
		expect(picks.map(({ id }) => id)).toEqual(["more", "near"]);
		expect(picks[0]?.reason).toEqual({ kind: "artist", name: "Loved" });
		expect(picks[1]?.reason).toEqual({ kind: "genre", name: "shoegaze" });
	});

	test("a low score keeps that genre away", () => {
		const picks = pick([signal("X", ["metal"], -2), signal("Y", ["trap"], 2)]);
		expect(picks.map(({ id }) => id)).toEqual(["far"]);
	});

	test("a favorite without genres borrows them from the catalogue", () => {
		const picks = pick([signal("LOVED", [], 2)]);
		expect(picks.map(({ id }) => id)).toContain("near");
	});

	test("leaves room for artists the person hasn't rated", () => {
		const wide = [
			...["a", "b", "c", "d"].map((name) => tasteCard(name, name, ["dub"])),
			tasteCard("new", "Unheard", ["dub"]),
			tasteCard("mix", "Various Artists", ["dub"]),
			...["p", "q", "r", "s", "t"].map((name) =>
				tasteCard(name, name, ["polka"]),
			),
		];
		const picks = pickAlbums({
			pool: wide,
			taste: readTaste(
				["a", "b", "c", "d", "Various Artists"].map((name) =>
					signal(name, ["dub"], 2),
				),
				wide,
			),
			isKnown: () => false,
			seed: "day",
			limit: 3,
		});
		expect(picks.map(({ id }) => id)).toContain("new");
		expect(picks.map(({ id }) => id)).not.toContain("mix");
	});

	test("weighs hearts and scores, songs less than albums", () => {
		const log = { rating: 90, liked: true, status: null, isSong: false };
		expect(logWeight(log)).toBe(3);
		expect(logWeight({ ...log, isSong: true })).toBe(1.5);
		expect(logWeight({ ...log, rating: 20, liked: false })).toBe(-2);
		expect(logWeight({ ...log, rating: null, liked: false })).toBe(0);
	});
});

describe("token box", () => {
	test("opens what it sealed, for the same owner only", () => {
		const sealed = sealToken("secret-token", "u1:spotify", SECRET);
		expect(sealed).not.toContain("secret-token");
		expect(openToken(sealed, "u1:spotify", SECRET)).toBe("secret-token");
		expect(openToken(sealed, "u2:spotify", SECRET)).toBeNull();
		expect(openToken(sealed, "u1:spotify", `${SECRET}x`)).toBeNull();
	});

	test("refuses changed, short-tagged and empty values", () => {
		const parts = sealToken("secret-token", "u1", SECRET).split(".");
		const shortTag = [parts[0], parts[1], parts[2]?.slice(0, 6), parts[3]].join(
			".",
		);
		expect(openToken(shortTag, "u1", SECRET)).toBeNull();
		expect(
			openToken([...parts.slice(0, 3), "AAAA"].join("."), "u1", SECRET),
		).toBeNull();
		expect(openToken(null, "u1", SECRET)).toBeNull();
	});
});

describe("connect state", () => {
	const state = "s".repeat(32);
	const cookieHeader =
		connectCookie("spotify", "u1", state).split(";")[0] ?? "";
	const valid = {
		cookieHeader,
		provider: "spotify",
		userId: "u1",
		state,
	} as const;

	test("accepts only the same browser, person, service and state", () => {
		expect(isConnectStateValid(valid)).toBe(true);
		expect(isConnectStateValid({ ...valid, userId: "u2" })).toBe(false);
		expect(isConnectStateValid({ ...valid, provider: "lastfm" })).toBe(false);
		expect(isConnectStateValid({ ...valid, state: "t".repeat(32) })).toBe(
			false,
		);
		expect(isConnectStateValid({ ...valid, state: undefined })).toBe(false);
		expect(isConnectStateValid({ ...valid, cookieHeader: null })).toBe(false);
	});
});

describe("album matching", () => {
	test("ignores editions, features, accents and symbols", () => {
		expect(normalizeTitle("Renaissance (Deluxe Edition)")).toBe("renaissance");
		expect(normalizeTitle("Abbey Road - 2019 Remastered")).toBe("abbey road");
		expect(normalizeTitle("Café & Co feat. Someone")).toBe("cafe and co");
	});

	test("keeps titles in other scripts", () => {
		expect(normalizeTitle("千のナイフ")).not.toBe("");
	});

	test("needs both title and artist", () => {
		const target = { title: "Blue", artistName: "Joni Mitchell" };
		expect(
			isSameAlbum(target, {
				title: "Blue (Remastered)",
				artistName: "Joni Mitchell",
			}),
		).toBe(true);
		expect(
			isSameAlbum(target, { title: "Blue", artistName: "LeAnn Rimes" }),
		).toBe(false);
		expect(
			isSameAlbum(
				{ title: "()", artistName: "A" },
				{ title: "[]", artistName: "A" },
			),
		).toBe(false);
	});
});

describe("catalogue rows", () => {
	test("drops rows without an id or cover", () => {
		expect(
			mapSitewideAlbum({ release_group_mbid: null, release_group_name: "X" }),
		).toBeNull();
		expect(
			mapSitewideAlbum({ release_group_mbid: ID_A, release_group_name: "X" }),
		).toBeNull();
		expect(
			mapSitewideAlbum({
				release_group_mbid: ID_A,
				release_group_name: "X",
				caa_id: 12,
				caa_release_mbid: ID_B,
			})?.coverUrl,
		).toBe(`https://coverartarchive.org/release/${ID_B}/12`);
	});

	test("skips new singles and rows without a type", () => {
		const row = {
			release_group_mbid: ID_A,
			release_name: "X",
			caa_id: 12,
			caa_release_mbid: ID_B,
		};
		expect(mapFreshRelease(row)).toBeNull();
		expect(
			mapFreshRelease({ ...row, release_group_primary_type: "Single" }),
		).toBeNull();
		expect(
			mapFreshRelease({ ...row, release_group_primary_type: "EP" }),
		).not.toBeNull();
		expect(
			mapFreshRelease({
				...row,
				release_group_primary_type: "Album",
				release_group_secondary_type: "Live",
			}),
		).toBeNull();
	});

	test("drops repeats and caps one artist", () => {
		const cards = [
			card("1", "a"),
			card("1", "a"),
			card("2", "a"),
			card("3", "a"),
			card("4", "b"),
		];
		expect(limitPerArtist(cards, 2).map((entry) => entry.id)).toEqual([
			"1",
			"2",
			"4",
		]);
	});

	test("only builds cover addresses from real ids", () => {
		expect(coverUrlFromArchive("../../etc", 1)).toBeNull();
		expect(coverUrlFromArchive(ID_A, "1/../2")).toBeNull();
		expect(isMbid(`${ID_A}/x`)).toBe(false);
	});
});

test("ranks by people, not by replays", () => {
	const fans = { ...card("fans", "a"), listenCount: 9000 };
	const wide = { ...card("wide", "b"), listenCount: 3000 };
	const popularity = new Map([
		["fans", { listens: 90_000, listeners: 100 }],
		["wide", { listens: 30_000, listeners: 3000 }],
	]);
	expect(rankByListeners([fans, wide], popularity)[0]?.id).toBe("wide");
});

describe("genres", () => {
	test("sorts by votes and can leave loose tags out", () => {
		const tags = [
			{ tag: "Seen Live", count: 9 },
			{ tag: "Rock", count: 5, genre_mbid: ID_A },
		];
		expect(topGenres(tags, { genresOnly: true })).toEqual(["rock"]);
		expect(topGenres(tags)).toEqual(["seen live", "rock"]);
	});

	test("looks at the top three only", () => {
		expect(isInGenreFamily(["trap", "pop rap"], "hiphop")).toBe(true);
		expect(isInGenreFamily(["jazz", "soul", "funk", "rock"], "rock")).toBe(
			false,
		);
	});
});

describe("tracks", () => {
	test("keeps disc and order, and drops tracks without a recording", () => {
		const tracks = mapReleaseTracks({
			media: [
				{
					position: 1,
					tracks: [
						{ position: 1, title: "One", recording: { id: ID_A, length: 90 } },
					],
				},
				{ position: 2, tracks: [{ position: 1, title: "Two" }] },
			],
		});
		expect(tracks).toEqual([
			{
				disc: 1,
				position: 1,
				songId: ID_A,
				title: "One",
				lengthMs: 90,
				artists: [],
			},
		]);
	});

	test("matches previews by title, then by place on the disc", () => {
		const tracks = [
			{ songId: "a", title: "Intro", disc: 1, position: 1 },
			{ songId: "b", title: "Intro", disc: 2, position: 1 },
			{ songId: "c", title: "Not there", disc: 1, position: 2 },
		];
		const rows = [
			{ trackName: "Intro", trackNumber: 1, discNumber: 1, previewUrl: "p1" },
			{ trackName: "Intro", trackNumber: 1, discNumber: 2, previewUrl: "p2" },
		];
		expect(matchPreviews(tracks, rows).map((row) => row.previewUrl)).toEqual([
			"p1",
			"p2",
		]);
	});

	test("reads detail again sooner for a new album", () => {
		const now = Date.parse("2026-12-23");
		const detailSyncedAt = new Date("2026-12-20");
		expect(
			isAlbumDetailStale({ detailSyncedAt: null, releaseDate: null }, now),
		).toBe(true);
		expect(
			isAlbumDetailStale({ detailSyncedAt, releaseDate: "2026-12-19" }, now),
		).toBe(true);
		expect(
			isAlbumDetailStale({ detailSyncedAt, releaseDate: "1997" }, now),
		).toBe(false);
	});
});

test("streaming links keep known https hosts only", () => {
	const relations = [
		"https://open.spotify.com/album/1",
		"http://tidal.com/album/1",
		"javascript:alert(1)",
		"https://open.spotify.com.evil.com/x",
		"https://artist.bandcamp.com/album/x",
	].map((resource) => ({ url: { resource } }));
	expect(streamingLinks(relations)).toEqual([
		"https://open.spotify.com/album/1",
		"https://artist.bandcamp.com/album/x",
	]);
});

test("search text can't add its own operators", () => {
	expect(luceneEscape('AC/DC "live" (x)')).toBe('AC\\/DC \\"live\\" \\(x\\)');
	expect(searchRank(90, 1_000_000)).toBeGreaterThan(searchRank(100, 10));
});

describe("services", () => {
	test("spotify uses the loopback address locally", () => {
		expect(spotifyRedirectUri("http://localhost:3001")).toBe(
			"http://127.0.0.1:3001/api/music/connect/spotify/callback",
		);
		expect(spotifyRedirectUri("https://example.com")).toStartWith(
			"https://example.com/",
		);
	});

	test("spotify skips podcasts", () => {
		expect(
			mapSpotifyTrack({ name: "Episode", type: "episode" }, null),
		).toBeNull();
	});

	test("last.fm signs parameters in order", () => {
		expect(signLastfm({ b: "2", a: "1" }, "s")).toBe(
			signLastfm({ a: "1", b: "2" }, "s"),
		);
		expect(signLastfm({ a: "1" }, "s")).toHaveLength(32);
	});

	test("last.fm drops its placeholder cover", () => {
		const image = [
			{ "#text": "https://x.test/2a96cbd8b46e442fc41c2b86b821562f.png" },
		];
		expect(mapLastfmTrack({ name: "A", image })?.coverUrl).toBeNull();
	});

	test("listenbrainz plays may have no match", () => {
		const play = mapLbListen({
			track_metadata: { track_name: "A", mbid_mapping: null },
		});
		expect(play?.albumMbid).toBeNull();
	});

	test("apple token is a valid ES256 signature locked to the site", () => {
		const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
		const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
		const token = createAppleDeveloperToken({
			teamId: "T",
			keyId: "K",
			privateKey: pem.replace(/\n/g, "\\n"),
			origin: "https://example.com",
		});
		const [head = "", body = "", signature = ""] = token.split(".");
		expect(
			verify(
				"sha256",
				Buffer.from(`${head}.${body}`),
				{ key: createPublicKey(pem), dsaEncoding: "ieee-p1363" },
				Buffer.from(signature, "base64url"),
			),
		).toBe(true);
		expect(
			JSON.parse(Buffer.from(body, "base64url").toString()).origin,
		).toEqual(["https://example.com"]);
	});
});

describe("who sees what's playing", () => {
	const base = {
		viewerId: "v",
		ownerId: "o",
		ownerPreferences: {},
		isMutual: false,
		isAppearingOffline: false,
	};
	test("mutual follows by default", () => {
		expect(canSeeListening(base)).toBe(false);
		expect(canSeeListening({ ...base, isMutual: true })).toBe(true);
	});
	test("nobody signed out, and nobody while appearing offline", () => {
		expect(canSeeListening({ ...base, viewerId: null, isMutual: true })).toBe(
			false,
		);
		expect(
			canSeeListening({ ...base, isMutual: true, isAppearingOffline: true }),
		).toBe(false);
	});
	test("everyone signed in when online status is public", () => {
		const ownerPreferences = { privacy: { presenceVisibility: "public" } };
		expect(canSeeListening({ ...base, ownerPreferences })).toBe(true);
	});
});

describe("appleAlbumFromLinks", () => {
	test("reads the album id and prefers the US store", () => {
		expect(
			appleAlbumFromLinks([
				"https://open.spotify.com/album/1",
				"https://music.apple.com/nz/album/6774745611",
				"https://music.apple.com/us/album/some-name/6774745612?uo=4",
			]),
		).toEqual({ country: "us", collectionId: "6774745612" });
		expect(
			appleAlbumFromLinks(["https://itunes.apple.com/gb/album/id269572838"]),
		).toEqual({ country: "gb", collectionId: "269572838" });
	});

	test("ignores links that are not an Apple album", () => {
		expect(
			appleAlbumFromLinks([
				"https://music.apple.com/us/artist/32940",
				"https://example.com/music.apple.com/us/album/1",
			]),
		).toBeNull();
	});
});

describe("spotifyPauseMs", () => {
	test("waits as long as Spotify asks, or 30 seconds without a number", () => {
		expect(spotifyPauseMs("3600")).toBe(3_600_000);
		expect(spotifyPauseMs("0")).toBe(0);
		expect(spotifyPauseMs(null)).toBe(30_000);
		expect(spotifyPauseMs("soon")).toBe(30_000);
	});
});

describe("albumsFromSongs", () => {
	test("lists each album once and skips songs without one", () => {
		const song = (albumId: string | null) => ({
			id: ID_A,
			title: "Creep",
			artistName: "Radiohead",
			artistId: null,
			albumId,
			albumTitle: "Pablo Honey",
			coverUrl: null,
			lengthMs: null,
		});
		const albums = albumsFromSongs([song(ID_B), song(null), song(ID_B)]);
		expect(albums.map((entry) => entry.id)).toEqual([ID_B]);
	});
});

describe("artistsFromSongs", () => {
	test("keeps matching artists once, under their own name", () => {
		const song = (artistId: string | null, artistName: string) => ({
			id: ID_A,
			title: "Replay",
			artistName,
			artistId,
			albumId: null,
			albumTitle: null,
			coverUrl: null,
			lengthMs: null,
		});
		const artists = artistsFromSongs(
			[
				song(ID_A, "Zendaya feat. Bobby Brackins"),
				song(ID_A, "Zendaya"),
				song(ID_B, "Labrinth"),
				song(null, "Zendaya"),
			],
			"zendaya",
		);
		expect(artists).toEqual([
			{ id: ID_A, name: "Zendaya", disambiguation: null },
		]);
	});
});

describe("rankArtists", () => {
	const artist = (id: string, name: string) => ({
		id,
		name,
		disambiguation: null,
	});

	test("puts the artist people listen to before others with the same name", () => {
		const ranked = rankArtists(
			[artist("band", "Drake"), artist("rapper", "Drake")],
			"drake",
			new Map([
				["band", 3],
				["rapper", 90_000],
			]),
		);
		expect(ranked.map(({ id }) => id)).toEqual(["rapper", "band"]);
	});

	test("leads with the exact name even when a longer one is played more", () => {
		const ranked = rankArtists(
			[artist("nick", "Nick Drake"), artist("rapper", "Drake")],
			"drake",
			new Map([
				["nick", 90_000],
				["rapper", 80_000],
			]),
		);
		expect(ranked.map(({ id }) => id)).toEqual(["rapper", "nick"]);
	});

	test("keeps names that miss a typed word last, however popular", () => {
		const ranked = rankArtists(
			[artist("other", "RHMan"), artist("nick", "Nick Drake")],
			"nick drake",
			new Map([["other", 1_000_000]]),
		);
		expect(ranked.map(({ id }) => id)).toEqual(["nick", "other"]);
	});
});

describe("markRepeats", () => {
	const synced = (title: string, artistName: string, albumId?: string) => ({
		title,
		artistName,
		albumId: albumId ?? null,
	});

	test("marks albums already logged, by id or by name", () => {
		const logged = [
			{ id: ID_A, title: "OK Computer", artistName: "Radiohead" },
		];
		const marked = markRepeats(
			[
				synced("Anything", "Anyone", ID_A),
				synced("OK Computer (Remastered)", "Radiohead"),
				synced("OK Computer", "Somebody Else"),
			],
			logged,
		);
		expect(marked.map(({ isRepeat }) => isRepeat)).toEqual([true, true, false]);
	});

	test("keeps the first of two services with the same album", () => {
		const marked = markRepeats(
			[synced("Kid A", "Radiohead"), synced("Kid A", "Radiohead")],
			[],
		);
		expect(marked.map(({ isRepeat }) => isRepeat)).toEqual([false, true]);
	});
});

describe("songs from a connected library on an album", () => {
	const song = (songId: string, title: string) => ({
		songId,
		title,
		artistName: "Madonna",
	});
	const synced = (title: string, changes = {}) => ({
		externalId: title,
		provider: "cider" as const,
		title,
		artistName: "madonna",
		isFavorite: false,
		...changes,
	});

	test("finds a song whose name is written a little differently", () => {
		expect(
			matchSyncedSongs(
				[song("a", "Don\u2019t Tell Me"), song("b", "Music")],
				[synced("Don't Tell Me", { isFavorite: true })],
			),
		).toEqual({
			favorites: ["a"],
			library: [{ songId: "a", provider: "cider" }],
		});
	});

	test("does not take a remix or another artist for the song", () => {
		expect(
			matchSyncedSongs(
				[song("a", "Hung Up")],
				[
					synced("Hung Up (SDP Remix)", { isFavorite: true }),
					synced("Hung Up", { artistName: "Someone Else" }),
				],
			),
		).toEqual({ favorites: [], library: [] });
	});

	test("a favorite made in Sense is not in the library", () => {
		expect(
			matchSyncedSongs(
				[song("a", "Music")],
				[synced("Music", { externalId: "favorite:music", isFavorite: true })],
			),
		).toEqual({ favorites: ["a"], library: [] });
	});
});

describe("an artist's concerts", () => {
	const event = (
		id: string,
		begin: string,
		changes: Partial<MbEvent> = {},
	) => ({
		id: `${id}0000000-0000-4000-8000-000000000000`,
		name: `Concert ${id}`,
		"life-span": { begin, end: begin },
		relations: [{ place: { id: "hall", name: "Hall" } }],
		...changes,
	});

	test("puts the soonest first and finds the country from the venue", () => {
		const places = new Map([
			[
				"hall",
				{
					id: "hall",
					area: { name: "Konstanz" },
					coordinates: { latitude: 47.668056, longitude: 9.213333 },
				},
			],
		]);
		const events = toArtistEvents(
			[
				event("a", "2027-07-07", { time: "18:00:00" }),
				event("b", "2027-01-02"),
			],
			places,
		);
		expect(events.map(({ date }) => date)).toEqual([
			"2027-01-02",
			"2027-07-07",
		]);
		expect(events[1]).toMatchObject({
			city: "Konstanz",
			countryCode: "DE",
			time: "18:00",
			endDate: null,
		});
	});

	test("leaves out cancelled concerts and ones without a day", () => {
		expect(
			toArtistEvents(
				[event("a", "2027-07-07", { cancelled: true }), event("b", "2027")],
				new Map(),
			),
		).toEqual([]);
	});
});

describe("an artist's banner", () => {
	const file = (title: string, width = 4000, height = 2600, index = 1) => ({
		title,
		index,
		imageinfo: [{ width, height }],
	});

	test("takes the first wide photo from a stage", () => {
		expect(
			pickBanner([
				file("File:Portrait at a concert.jpg", 2000, 3000, 1),
				file("File:Wax figure, live tour.jpg", 4000, 2600, 2),
				file("File:Red carpet.jpg", 4000, 2600, 3),
				file("File:Paris concert 2.jpg", 4000, 2600, 5),
				file("File:Paris concert 1.jpg", 4000, 2600, 4),
			])?.title,
		).toBe("File:Paris concert 1.jpg");
	});
});

test("a genre wins over a label, and an empty filter is none", () => {
	expect(parseMusicFacet({ genre: " pop " })).toEqual({
		kind: "genre",
		name: "pop",
	});
	expect(parseMusicFacet({ label: "XL Recordings" })?.kind).toBe("label");
	expect(parseMusicFacet({ label: "  " })).toBeNull();
});

describe("names as logos", () => {
	const claim = (value: string, rank = "normal") => ({
		rank,
		mainsnak: { datavalue: { value } },
	});

	test("the logo in use now wins over older ones and a signature", () => {
		expect(
			pickLogo({
				P154: [claim("Old.svg"), claim("New.svg", "preferred")],
				P109: [claim("Signature.svg")],
			}),
		).toBe("New.svg");
	});

	test("photos of a logo are skipped, and a signature steps in", () => {
		expect(
			pickLogo({ P154: [claim("Sign.jpg")], P109: [claim("Name.png")] }),
		).toBe("Name.png");
		expect(pickLogo(undefined)).toBeNull();
	});

	test("album logos are listed by album", () => {
		const row = (album: string, file: string) => ({
			album: { value: album },
			file: {
				value: `http://commons.wikimedia.org/wiki/Special:FilePath/${file}`,
			},
		});
		expect(
			toLogoFiles({
				results: {
					bindings: [row("a", "Eyes%20wide%20open.png"), row("b", "B.jpg")],
				},
			}),
		).toEqual({ a: "Eyes wide open.png" });
	});
});

test("top songs count one song once, whatever its version", () => {
	const row = (last: string, name: string) => ({
		recording_mbid: `9e2ad5bc-c6f9-40d2-a36f-3122ee2072a${last}`,
		recording_name: name,
	});
	const songs = pickTopSongs(
		[row("1", "Creep"), row("2", "Creep (Live)"), row("3", "Nude")],
		"artist",
	);
	expect(songs.map(({ title }) => title)).toEqual(["Creep", "Nude"]);
});

describe("an artist's songs in a connected library", () => {
	const row = (externalId: string, title: string, artistName: string) => ({
		externalId,
		provider: "cider" as const,
		title,
		artistName,
		albumTitle: "Album",
		coverUrl: null,
		isFavorite: externalId.startsWith("favorite:"),
	});

	test("favorites come first, and a song is there once", () => {
		const songs = pickArtistSongs("Radiohead", [
			row("1", "Airbag", "Radiohead"),
			row("2", "Creep", "Radiohead"),
			row("favorite:creep", "Creep", "radiohead"),
			row("3", "Halo", "Beyoncé"),
		]);
		expect(
			songs.map(({ externalId, isFavorite }) => [externalId, isFavorite]),
		).toEqual([
			["2", true],
			["1", false],
		]);
	});

	test("an artist whose name only starts the same is left out", () => {
		expect(
			pickArtistSongs("Air", [row("1", "La Femme", "Air Supply")]),
		).toEqual([]);
	});

	test("a shared credit counts", () => {
		expect(
			pickArtistSongs("Radiohead", [row("1", "Duet", "Radiohead & Björk")]),
		).toHaveLength(1);
	});
});

describe("in rotation", () => {
	const HOUR = 60 * 60_000;
	const now = Date.parse("2026-12-24T12:00:00Z");
	const play = (
		title: string,
		hoursAgo: number,
		provider: "cider" | "listenbrainz" = "cider",
	) => ({
		provider,
		title,
		artistName: "Radiohead",
		albumTitle: "OK Computer",
		coverUrl: null,
		url: null,
		albumId: null,
		playedAt: new Date(now - hoursAgo * HOUR),
	});
	const times = (title: string, count: number, from = 1) =>
		Array.from({ length: count }, (_, i) => play(title, from + i));

	test("an album needs five plays in a week, across two songs", () => {
		const five = [...times("Airbag", 3), ...times("Lucky", 2)];
		expect(pickRotation(five, now).albums).toHaveLength(1);
		expect(pickRotation(five.slice(1), now).albums).toHaveLength(0);
		expect(pickRotation(times("Airbag", 9), now).albums).toHaveLength(0);
	});

	test("a song counts by week, then by month, and older plays don't", () => {
		expect(pickRotation(times("Airbag", 3), now).songs).toHaveLength(1);
		expect(pickRotation(times("Airbag", 5, 24 * 10), now).songs).toEqual([]);
		expect(pickRotation(times("Airbag", 6, 24 * 10), now).songs).toHaveLength(
			1,
		);
		expect(pickRotation(times("Airbag", 9, 24 * 31), now).songs).toEqual([]);
	});

	test("one play reported by two services counts once", () => {
		const both = [1, 2].flatMap((hour) => [
			play("Airbag", hour),
			play("Airbag", hour, "listenbrainz"),
		]);
		expect(pickRotation(both, now).songs).toEqual([]);
	});

	test("places fit the column and old plays never take one", () => {
		const slot = playSlot(new Date(now));
		expect(slot).toBeGreaterThanOrEqual(FIRST_SLOT);
		expect(slot).toBeLessThan(32_767);
		expect(playSlot(new Date(now))).toBe(slot);
		expect(isFreshPlay(new Date("2023-03-20"), now)).toBe(false);
	});
});
