import { describe, expect, test } from "bun:test";

import { appleSongs } from "./music-apple-search";
import { readAppleRows } from "./music-artist-catalogue";
import {
	explicitAccessOf,
	gateClips,
	gateVideos,
	isExplicitRow,
	markExplicit,
} from "./music-explicit";
import type { SongCard } from "./music-map";
import { matchPreviews } from "./music-previews";
import { mergeCards } from "./music-search";

const NOW = new Date("2026-12-24T12:00:00");

describe("who may hear explicit songs", () => {
	test("needs an account and a date of birth of 18 or more", () => {
		expect(explicitAccessOf(null, null, NOW)).toBe("sign-in");
		expect(explicitAccessOf("user", null, NOW)).toBe("birth-date");
		expect(explicitAccessOf("user", "2010-01-01", NOW)).toBe("under-18");
		expect(explicitAccessOf("user", "2008-12-25", NOW)).toBe("under-18");
		expect(explicitAccessOf("user", "2008-12-24", NOW)).toBe("allowed");
	});

	test("the clip of an explicit song is only sent to them", () => {
		const previews = {
			appleMusicUrl: "album",
			songs: [
				{ songId: "a", previewUrl: "p1", url: "u1", isExplicit: true },
				{ songId: "b", previewUrl: "p2", url: "u2", isExplicit: false },
			],
		};
		const kept = gateClips(previews, "sign-in");
		expect(kept.explicitAccess).toBe("sign-in");
		expect(kept.songs.map(({ previewUrl }) => previewUrl)).toEqual([
			null,
			"p2",
		]);
		expect(kept.songs[0]).toMatchObject({ isExplicit: true, url: "u1" });
		// The answer everyone shares stays whole.
		expect(previews.songs[0]?.previewUrl).toBe("p1");
		expect(gateClips(previews, "allowed").songs).toEqual(previews.songs);
	});

	test("nor is the clip of an explicit video", () => {
		const video = {
			id: "1",
			title: "One",
			artistName: "A",
			year: 2020,
			imageUrl: null,
			clipUrl: "clip",
			url: "u",
		};
		const catalogue = {
			latest: null,
			albums: [],
			singles: [],
			live: [],
			other: [],
			appearsOn: [],
			videos: [
				{ ...video, isExplicit: true },
				{ ...video, id: "2", isExplicit: false },
			],
		};
		const urls = (access: "allowed" | "under-18") =>
			gateVideos(catalogue, access).videos.map(({ clipUrl }) => clipUrl);
		expect(urls("under-18")).toEqual([null, "clip"]);
		expect(urls("allowed")).toEqual(["clip", "clip"]);
	});
});

describe("which songs are explicit", () => {
	test("the explicit version, and the clean copy of one", () => {
		expect(isExplicitRow({ trackExplicitness: "explicit" })).toBe(true);
		expect(isExplicitRow({ trackExplicitness: "cleaned" })).toBe(true);
		expect(isExplicitRow({ trackExplicitness: "notExplicit" })).toBe(false);
		expect(isExplicitRow({})).toBe(false);
	});

	const row = {
		wrapperType: "track",
		kind: "song",
		trackId: 1,
		trackName: "HUMBLE.",
		artistName: "Kendrick Lamar",
		collectionId: 2,
		collectionName: "DAMN.",
		collectionViewUrl: "https://music.apple.com/us/album/2",
		trackViewUrl: "https://music.apple.com/us/album/2?i=1",
		trackNumber: 8,
		previewUrl: "p",
		trackExplicitness: "explicit",
	};

	test("search and previews carry the mark", () => {
		expect(appleSongs([row])[0]?.isExplicit).toBe(true);
		const track = { songId: "a", title: "HUMBLE.", disc: 1, position: 8 };
		expect(matchPreviews([track], [row])[0]?.isExplicit).toBe(true);
	});

	test("a song found in two sources keeps it", () => {
		const song = {
			id: "3b7a2f0e-1f63-4a4b-9a53-0d7b1f7f2a11",
			title: "HUMBLE.",
			artistName: "Kendrick Lamar",
			artistId: null,
			albumId: null,
			albumTitle: null,
			coverUrl: null,
			lengthMs: null,
		};
		const [apple] = appleSongs([row]);
		if (!apple) throw new Error("no song");
		expect(mergeCards<SongCard>([apple, song])[0]).toMatchObject({
			id: song.id,
			isExplicit: true,
		});
		expect(mergeCards<SongCard>([song, apple])[0]?.isExplicit).toBe(true);
	});

	test("top songs take it from Apple's row for the same song", () => {
		const songs = [
			{ title: "HUMBLE.", artistName: "Kendrick Lamar" },
			{ title: "LOVE.", artistName: "Kendrick Lamar" },
		];
		expect(markExplicit(songs, [row]).map((s) => s.isExplicit)).toEqual([
			true,
			false,
		]);
	});

	test("videos carry it", () => {
		const video = { ...row, kind: "music-video" };
		const { videos } = readAppleRows([video], { id: "x", name: "K" }, 5);
		expect(videos[0]?.isExplicit).toBe(true);
	});
});
