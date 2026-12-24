import { expect, test } from "bun:test";

import { groupListingVideos, hasListingVideos } from "./listing-videos";

const video = (key: string, type: string, extra = {}) => ({
	key,
	type,
	name: key,
	site: "YouTube",
	official: true,
	...extra,
});

test("sorts official trailers first and splits the rest by kind", () => {
	const videos = groupListingVideos([
		video("teaser1", "Teaser"),
		video("fantrailer", "Trailer", { official: false }),
		video("older01", "Trailer", { published_at: "2024-01-01" }),
		video("newer01", "Trailer", { published_at: "2024-02-01" }),
		video("clip001", "Clip"),
		video("making1", "Behind the Scenes"),
	]);
	expect(videos.trailers.map((v) => v.key)).toEqual([
		"newer01",
		"older01",
		"fantrailer",
		"teaser1",
	]);
	expect(videos.clips.map((v) => v.key)).toEqual(["clip001"]);
	expect(videos.extras.map((v) => v.key)).toEqual(["making1"]);
});

test("sorts dates that arrive as Date objects", () => {
	const videos = groupListingVideos([
		video("older01", "Trailer", { published_at: new Date("2024-01-01") }),
		video("newer01", "Trailer", { published_at: new Date("2024-02-01") }),
	]);
	expect(videos.trailers.map((v) => v.key)).toEqual(["newer01", "older01"]);
});

test("drops other hosts, unknown kinds, repeats and odd keys", () => {
	const videos = groupListingVideos([
		video("vimeo01", "Trailer", { site: "Vimeo" }),
		video("bad key?", "Trailer"),
		video("opening", "Opening Credits"),
		video("clip001", "Clip"),
		video("clip001", "Clip"),
	]);
	expect(videos.trailers).toEqual([]);
	expect(videos.clips).toHaveLength(1);
	expect(hasListingVideos(groupListingVideos(undefined))).toBe(false);
});
