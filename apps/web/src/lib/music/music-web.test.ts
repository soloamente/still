import { describe, expect, test } from "bun:test";
import { readableCoverSrc } from "../search-dialog-people-portrait-scrim";
import {
	ALL_COUNTRIES,
	eventCountries,
	eventDay,
	startCountry,
} from "./artist-events";
import {
	appleIds,
	findSame,
	matchKey,
	parseCatalogItem,
	placeInCiderQueue,
	placeInQueue,
	planCiderMoves,
} from "./cider-match";
import {
	parseCiderAlbums,
	parseCiderPlayback,
	parseCiderPlayer,
	parseCiderPlays,
	parseCiderQueue,
	parseCiderSongs,
	parseLovedIds,
} from "./cider-parse";
import { type Heard, hearSong } from "./cider-plays";
import { filterItems } from "./filter-search-items";
import { coverArchiveUrl, musicCoverUrl } from "./music-cover";
import {
	artistLinks,
	artistsNamed,
	formatAlbumLength,
	formatReleaseDate,
	formatTrackLength,
	groupByDisc,
	hasArtistLead,
	listenLinks,
	mergeDiarySongs,
} from "./music-format";
import type { MusicDiaryEntry, RecentPlay } from "./music-types";
import { canRemoveAt, dockSizeAfterDrag, returnPlace } from "./queue-edit";
import { wordmarkLook } from "./wordmark";

const ID = "816622b2-f889-4264-b389-1d34199584ae";

describe("covers", () => {
	test("archive covers go through our own address and back", () => {
		const url = musicCoverUrl(
			`https://coverartarchive.org/release/${ID}/47025954635`,
			250,
		);
		expect(url).toBe(`/music-cover/release/${ID}/47025954635-250`);
		expect(
			coverArchiveUrl({ kind: "release", id: ID, file: "47025954635-250" }),
		).toBe(
			`https://archive.org/download/mbid-${ID}/mbid-${ID}-47025954635_thumb250.jpg`,
		);
		expect(
			musicCoverUrl(`https://coverartarchive.org/release-group/${ID}/front`),
		).toBe(`/music-cover/album/${ID}/front-500`);
	});

	test("service covers stay where they are, unsafe ones are dropped", () => {
		expect(musicCoverUrl("https://i.scdn.co/image/a")).toBe(
			"https://i.scdn.co/image/a",
		);
		expect(musicCoverUrl("javascript:alert(1)")).toBeNull();
		expect(
			musicCoverUrl(
				"https://is1-ssl.mzstatic.com/image/thumb/a/600x600bb.jpg",
				250,
			),
		).toBe("https://is1-ssl.mzstatic.com/image/thumb/a/250x250bb.jpg");
	});

	test("the route can't be pointed at anything else", () => {
		for (const params of [
			{ kind: "release", id: "../../x", file: "1-500" },
			{ kind: "release", id: ID, file: "1-9999" },
			{ kind: "release", id: ID, file: "front-500" },
			{ kind: "album", id: ID, file: "1-500" },
			{ kind: "other", id: ID, file: "front-500" },
		]) {
			expect(coverArchiveUrl(params)).toBeNull();
		}
	});
});

test("lengths and dates", () => {
	expect(formatTrackLength(215_000)).toBe("3:35");
	expect(formatTrackLength(3_661_000)).toBe("1:01:01");
	expect(formatTrackLength(null)).toBeNull();
	expect(formatAlbumLength(3_192_000)).toBe("53 min");
	expect(formatAlbumLength(3_600_000)).toBe("1 h");
	expect(formatReleaseDate("1997-05-21")).toBe("May 21, 1997");
	expect(formatReleaseDate("1997-05")).toBe("May 1997");
	expect(formatReleaseDate("1997")).toBe("1997");
	expect(formatReleaseDate("soon")).toBeNull();
});

test("tracks are grouped by disc in order", () => {
	const track = (disc: number, position: number) => ({
		disc,
		position,
		songId: `${disc}-${position}`,
		title: "",
		lengthMs: null,
		artistName: null,
	});
	expect(
		groupByDisc([track(2, 1), track(1, 1), track(1, 2)]).map((group) => [
			group.disc,
			group.tracks.length,
		]),
	).toEqual([
		[1, 2],
		[2, 1],
	]);
});

test("listen links go straight to the album where the address is known", () => {
	const links = listenLinks(
		["https://open.spotify.com/album/1", "https://evil.com/open.spotify.com"],
		"OK Computer",
		"Radiohead",
	);
	expect(links[0]).toEqual({
		service: "Spotify",
		url: "https://open.spotify.com/album/1",
		isDirect: true,
	});
	expect(links.find((link) => link.service === "Deezer")).toEqual({
		service: "Deezer",
		url: "https://www.deezer.com/search/Radiohead%20OK%20Computer",
		isDirect: false,
	});
});

describe("artistsNamed", () => {
	const artist = (name: string) => ({ id: name, name, disambiguation: null });

	test("ignores accents and drops names that miss a typed word", () => {
		const found = artistsNamed(
			[artist("Beyoncé"), artist("Solange")],
			"beyonce",
		);
		expect(found.map(({ name }) => name)).toEqual(["Beyoncé"]);
	});

	test("keeps the list short", () => {
		const many = Array.from({ length: 9 }, (_, i) => artist(`Drake ${i}`));
		expect(artistsNamed(many, "drake")).toHaveLength(5);
	});

	test("leads with the exact name, then those with a picture", () => {
		const found = artistsNamed(
			[
				artist("Drake Bell"),
				{ ...artist("Nick Drake"), photoUrl: "https://p" },
				artist("Drake"),
			],
			"drake",
		);
		expect(found.map(({ name }) => name)).toEqual([
			"Drake",
			"Nick Drake",
			"Drake Bell",
		]);
	});

	test("gives the large card to the actor when both have the name", () => {
		const gaga = { ...artist("Lady Gaga"), photoUrl: "https://p" };
		const actor = { name: "Lady Gaga", profileUrl: "https://q" };
		expect(hasArtistLead([gaga], [], "lady gaga")).toBe(true);
		expect(hasArtistLead([gaga], [actor], "lady gaga")).toBe(false);
	});
});

describe("mergeDiarySongs", () => {
	const log = (title: string, listenedAt: string) =>
		({
			id: title,
			listenedAt,
			song: { id: title, title, artistName: "A" },
		}) as MusicDiaryEntry;
	const play = (title: string, playedAt: string | null): RecentPlay => ({
		provider: "spotify",
		title,
		artistName: "A",
		coverUrl: null,
		url: null,
		playedAt,
	});
	const titles = (songs: ReturnType<typeof mergeDiarySongs>) =>
		songs.map((song) =>
			song.kind === "log" ? `log ${song.entry.song?.title}` : song.play.title,
		);

	test("orders logs and plays by date, each song once", () => {
		const songs = mergeDiarySongs(
			[log("One", "2026-12-20T00:00:00Z")],
			[
				play("One", "2026-12-23T00:00:00Z"),
				play("Two", "2026-12-22T00:00:00Z"),
				play("Two", "2026-12-21T00:00:00Z"),
				play("Undated", null),
			],
			false,
		);
		expect(titles(songs)).toEqual(["Two", "log One", "Undated"]);
	});

	test("holds back plays older than the logs loaded so far", () => {
		const songs = mergeDiarySongs(
			[log("One", "2026-12-20T00:00:00Z")],
			[play("Old", "2026-12-01T00:00:00Z"), play("Undated", null)],
			true,
		);
		expect(titles(songs)).toEqual(["log One"]);
	});
});

describe("Cider answers", () => {
	test("library songs keep a small cover and need an id and a title", () => {
		const songs = parseCiderSongs({
			data: {
				items: [
					{
						id: "i.1",
						name: "Drop dead",
						artistName: "Olivia Rodrigo",
						artwork: { url: "https://a.example/{w}x{h}.jpg" },
					},
					{ id: "i.2" },
				],
			},
		});
		expect(songs).toHaveLength(1);
		expect(songs[0]?.coverUrl).toBe("https://a.example/300x300.jpg");
	});

	test("only a love rating counts as a favorite, wrapped or not", () => {
		const data = [
			{ id: "i.1", attributes: { value: 1 } },
			{ id: "i.2", attributes: { value: -1 } },
		];
		expect(parseLovedIds({ data })).toEqual(["i.1"]);
		expect(parseLovedIds({ data: { data } })).toEqual(["i.1"]);
		expect(parseLovedIds({})).toEqual([]);
	});

	const nowPlaying = {
		name: "Song Title",
		artistName: "Artist",
		albumName: "Album",
		artwork: { url: "https://a.mzstatic.com/x/{w}x{h}{c}.{f}" },
	};

	test("tells playing, paused and stopped apart", () => {
		const read = (state: string) =>
			parseCiderPlayback({ data: { state, nowPlaying } });
		expect(read("playing")?.isPlaying).toBe(true);
		expect(read("paused")?.isPlaying).toBe(false);
		expect(read("stopped")).toBeNull();
		expect(parseCiderPlayback({ data: { state: "playing" } })).toBeNull();
	});

	test("fills in the artwork size", () => {
		const now = parseCiderPlayback({ data: { state: "playing", nowPlaying } });
		expect(now?.coverUrl).toBe("https://a.mzstatic.com/x/1200x1200bb.jpg");
	});

	test("skips library rows without a name", () => {
		const albums = parseCiderAlbums({
			data: {
				items: [{ id: "l.1", name: "In Rainbows" }, { id: "l.2" }, null],
			},
		});
		expect(albums.map(({ title }) => title)).toEqual(["In Rainbows"]);
	});

	test("reads recent plays with or without the extra wrapper", () => {
		const rows = [{ attributes: { name: "Song", artistName: "Artist" } }];
		expect(parseCiderPlays({ data: rows })).toHaveLength(1);
		expect(parseCiderPlays({ data: { data: rows } })).toHaveLength(1);
		expect(parseCiderPlays(null)).toEqual([]);
	});
});

describe("songs in Cider", () => {
	test("reads the ids in an Apple Music link", () => {
		expect(
			appleIds(
				"https://music.apple.com/us/album/buddy-holly/203709337?i=203709340",
			),
		).toEqual({ albumId: "203709337", songId: "203709340" });
		expect(appleIds(null)).toEqual({ albumId: null, songId: null });
	});

	test("matches titles whatever the extras and accents", () => {
		expect(matchKey("Déjà Vu (feat. Someone)")).toBe(matchKey("deja vu"));
		expect(matchKey("夜に駆ける")).not.toBe("");
		expect(matchKey("(((")).not.toBe("");
	});

	test("finds the same song, never another artist's", () => {
		const songs = [
			{ id: "1", title: "Halo", artistName: "Someone Else" },
			{ id: "2", title: "Halo (Live)", artistName: "Beyoncé" },
			{ id: "3", title: "Halo", artistName: "Beyoncé" },
		];
		expect(findSame(songs, { title: "Halo", artistName: "Beyoncé" })?.id).toBe(
			"3",
		);
		expect(findSame(songs, { title: "Halo", artistName: "Nobody" })).toBeNull();
	});

	test("reads a catalogue album, wrapped or not", () => {
		const album = {
			id: "9",
			attributes: { name: "A", artistName: "B" },
			relationships: {
				tracks: { data: [{ id: "1", attributes: { name: "One" } }] },
			},
		};
		for (const body of [{ data: [album] }, { data: { data: [album] } }]) {
			expect(parseCatalogItem(body)?.tracks).toEqual([
				{ id: "1", title: "One", artistName: "" },
			]);
		}
	});

	test("keeps its place when two songs share a name", () => {
		const titles = ["Intro", "Song", "Intro"];
		expect(placeInQueue(titles, "Intro", 1)).toBe(2);
		expect(placeInQueue(titles, "Other", 0)).toBe(-1);
	});

	test("reads the place in the song", () => {
		const player = parseCiderPlayer({
			data: {
				state: "paused",
				nowPlaying: { name: "One" },
				time: { currentTime: 45.2, duration: 240 },
			},
		});
		expect(player).toMatchObject({
			isPlaying: false,
			elapsed: 45.2,
			duration: 240,
		});
	});
});

describe("the queue", () => {
	test("keeps a song playing when one is removed", () => {
		expect(canRemoveAt(3, 0, 0)).toBe(true);
		expect(canRemoveAt(3, 2, 2)).toBe(false);
		expect(canRemoveAt(3, 1, 2)).toBe(true);
		expect(canRemoveAt(3, 1, 0)).toBe(false);
	});

	test("puts a removed song back where it was, or next", () => {
		expect(returnPlace(4, 1, 6)).toBe(4);
		expect(returnPlace(0, 0, 2)).toBe(1);
		expect(returnPlace(5, 0, 3)).toBe(3);
	});

	test("reads Cider's queue and finds a song from the current one on", () => {
		const song = (id: string, name: string) => ({
			track: { id, type: "songs", attributes: { name } },
		});
		const { position, items } = parseCiderQueue({
			data: {
				items: [song("1", "A"), song("2", "B"), song("3", "A")],
				position: 1,
			},
		});
		expect(position).toBe(1);
		expect(placeInCiderQueue(items, { id: "x", title: "A" }, position)).toBe(2);
		expect(placeInCiderQueue(items, { id: "x", title: "C" }, 0)).toBe(-1);
		expect(parseCiderQueue(null)).toEqual({ position: 0, items: [] });
	});
});

describe("dragging the player", () => {
	const stops = { full: 0, small: 400, closed: 500 };

	test("ends at the nearest size", () => {
		expect(dockSizeAfterDrag(390, 0, stops)).toBe("small");
		expect(dockSizeAfterDrag(480, 0, stops)).toBe("closed");
		expect(dockSizeAfterDrag(120, 0, stops)).toBe("full");
	});

	test("follows a flick", () => {
		expect(dockSizeAfterDrag(380, -1500, stops)).toBe("full");
		expect(dockSizeAfterDrag(410, 900, stops)).toBe("closed");
	});
});

describe("an artist's concerts", () => {
	const events = [
		{ countryCode: "SE" },
		{ countryCode: "DE" },
		{ countryCode: null },
		{ countryCode: "DE" },
	];

	test("start in the viewer's country only when there is a date in it", () => {
		expect(startCountry(events, "DE")).toBe("DE");
		expect(startCountry(events, "IT")).toBe(ALL_COUNTRIES);
		expect(startCountry(events, null)).toBe(ALL_COUNTRIES);
	});

	test("list the viewer's country first, then the others by name", () => {
		expect(eventCountries(events, "IT")).toEqual(["IT", "DE", "SE"]);
	});

	test("keep the day it is on, whatever the reader's time zone", () => {
		expect(eventDay("2027-01-02")).toEqual({
			month: "Jan",
			day: "2",
			year: "2027",
		});
	});
});

test("typing inside a genre looks through titles and artists", () => {
	const item = (id: string, title: string, line: string) => ({
		id,
		title,
		line,
		href: "",
		coverUrl: null,
	});
	const items = [
		item("a", "Music", "Madonna"),
		item("b", "1989", "Taylor Swift"),
	];
	expect(filterItems(items, "mad mus").map(({ id }) => id)).toEqual(["a"]);
	expect(filterItems(items, "")).toHaveLength(2);
});

test("an artist photo's colour is read from a small copy", () => {
	expect(
		readableCoverSrc(
			"https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/X.jpg/1920px-X.jpg",
		),
	).toBe(
		"https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/X.jpg/250px-X.jpg",
	);
});

describe("a logo in place of a name", () => {
	/** 4×4, see-through except the middle four pixels. */
	const drawn = (inks: number[][], isBoxed = false) =>
		Array.from({ length: 16 }, (_, at) => {
			const middle = [5, 6, 9, 10].indexOf(at);
			if (middle >= 0) return [...(inks[middle % inks.length] ?? []), 255];
			return isBoxed ? [255, 255, 255, 255] : [0, 0, 0, 0];
		}).flat();

	test("one ink takes the page's text colour", () => {
		expect(wordmarkLook(drawn([[20, 20, 20]]), 4, 4)).toBe("ink");
	});

	test("several colours stay as they are", () => {
		const look = wordmarkLook(
			drawn([
				[255, 255, 255],
				[255, 230, 0],
				[90, 90, 90],
				[255, 255, 255],
			]),
			4,
			4,
		);
		expect(look).toBe("light-art");
	});

	test("letters cropped right to their edge still count", () => {
		const ink = [20, 20, 20, 255];
		const none = [0, 0, 0, 0];
		const letters = [ink, none, ink, none, ink, none, ink, none].flat();
		expect(wordmarkLook(letters, 4, 2)).toBe("ink");
	});

	test("a picture with its own background is left out", () => {
		expect(wordmarkLook(drawn([[20, 20, 20]], true), 4, 4)).toBeNull();
	});
});

describe("hearSong", () => {
	const seen = (elapsed: number, title = "Airbag", isPlaying = true) => ({
		title,
		artistName: "Radiohead",
		isPlaying,
		elapsed,
		duration: 280,
	});
	/** How many plays a run of looks at Cider counts. */
	const plays = (looks: ReturnType<typeof seen>[]) => {
		let last: Heard | null = null;
		let count = 0;
		for (const look of looks) {
			const { heard, isPlay } = hearSong(last, look);
			last = heard;
			if (isPlay) count += 1;
		}
		return count;
	};

	test("a song counts once, after half a minute", () => {
		expect(plays([seen(5), seen(25)])).toBe(0);
		expect(plays([seen(5), seen(35), seen(45), seen(200)])).toBe(1);
	});

	test("the same song from the beginning is a new play", () => {
		expect(plays([seen(40), seen(270), seen(3), seen(40)])).toBe(2);
		expect(plays([seen(200), seen(120), seen(130)])).toBe(1);
	});

	test("a paused song isn't a play", () => {
		expect(plays([seen(100, "Lucky", false)])).toBe(0);
	});
});

describe("Cider's queue in order", () => {
	const song = (id: string, title = id) => ({ id, title });
	const songs = (ids: string) => [...ids].map((id) => song(id));
	/** The queue after the moves, as one word. */
	const after = (queue: string, position: number, wanted: string) => {
		const items = songs(queue);
		return planCiderMoves(items, position, songs(wanted))
			.reduce((list, { from, to }) => {
				const [moved] = list.slice(from, from + 1);
				return moved ? list.toSpliced(from, 1).toSpliced(to, 0, moved) : list;
			}, items)
			.map(({ id }) => id)
			.join("");
	};

	test("a reversed queue is turned around", () => {
		expect(after("aedcb", 0, "bcde")).toBe("abcde");
	});

	test("autoplay's songs come after the album", () => {
		expect(after("axybcd", 0, "bcd")).toBe("abcdxy");
		expect(planCiderMoves(songs("abcd"), 0, songs("bcd"))).toEqual([]);
	});

	test("a song that started meanwhile stays where it is", () => {
		expect(after("abdc", 1, "bcd")).toBe("abcd");
	});

	test("songs whose names only differ in brackets are told apart", () => {
		const items = [song("1", "Solo"), song("2", "Solo (Reprise)")];
		expect(placeInCiderQueue(items, song("2", "Solo (Reprise)"), 0)).toBe(1);
		expect(placeInCiderQueue(items, song("", "Solo (Reprise)"), 0)).toBe(1);
		expect(placeInQueue(["Solo", "Solo (Reprise)"], "Solo (Reprise)", 0)).toBe(
			1,
		);
	});
});

test("an artist's own pages come before a search", () => {
	const links = artistLinks(
		[
			"https://open.spotify.com/artist/1",
			"https://www.last.fm/music/Frank+Ocean",
			"https://evil.com/deezer.com",
		],
		"Frank Ocean",
	);
	const of = (service: string) =>
		links.find((link) => link.service === service);
	expect(of("Spotify")).toEqual({
		service: "Spotify",
		url: "https://open.spotify.com/artist/1",
		isDirect: true,
	});
	expect(of("Last.fm")?.isDirect).toBe(true);
	expect(of("Deezer")?.url).toBe(
		"https://www.deezer.com/search/Frank%20Ocean/artist",
	);
	expect(of("SoundCloud")).toBeUndefined();
});
