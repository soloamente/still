import { describe, expect, test } from "bun:test";
import {
	type NewRelease,
	parseNewReleases,
	releasesToAnnounce,
	type SearchedGroup,
} from "./music-artist-releases";

const NOW = new Date("2026-12-24T12:00:00Z");
const ARTIST = "4ebc87d8-005d-4f91-bc17-fe792f08432a";
const ALBUM = "eb5f8bc6-2948-465c-aeda-ceaf0c7f247e";

const group = (extra: Partial<SearchedGroup> = {}): SearchedGroup => ({
	id: ALBUM,
	title: "New one",
	"first-release-date": "2026-12-20",
	"primary-type": "Album",
	"artist-credit": [{ artist: { id: ARTIST } }],
	...extra,
});

const release: NewRelease = {
	id: ALBUM,
	title: "New one",
	type: "Album",
	releaseDate: "2026-12-20",
	artistIds: [ARTIST],
};

describe("parseNewReleases", () => {
	test("keeps a recent album with its artists", () => {
		expect(parseNewReleases([group()], NOW)).toEqual([release]);
	});

	test("leaves out old, unreleased and loosely dated albums", () => {
		const dates = ["2026-10-01", "2026-12-25", "2026-12", ""];
		const groups = dates.map((date) => group({ "first-release-date": date }));
		expect(parseNewReleases(groups, NOW)).toEqual([]);
	});

	test("leaves out singles, live albums and compilations, not mixtapes", () => {
		const found = parseNewReleases(
			[
				group({ "primary-type": "Single" }),
				group({ "secondary-types": ["Live"] }),
				group({ "secondary-types": ["Compilation"] }),
				group({ title: "Tape", "secondary-types": ["Mixtape/Street"] }),
			],
			NOW,
		);
		expect(found.map(({ title }) => title)).toEqual(["Tape"]);
	});
});

describe("releasesToAnnounce", () => {
	const favorite = {
		artistId: ARTIST,
		announced: [] as string[],
		createdAt: new Date("2026-12-01T10:00:00Z"),
	};

	test("announces an album out since the artist was favorited", () => {
		expect(releasesToAnnounce(favorite, [release])).toEqual([release]);
	});

	test("says nothing twice, or about what was already out", () => {
		const told = { ...favorite, announced: [ALBUM] };
		const late = { ...favorite, createdAt: new Date("2026-12-20T10:00:00Z") };
		expect(releasesToAnnounce(told, [release])).toEqual([]);
		expect(releasesToAnnounce(late, [release])).toEqual([]);
	});

	test("ignores albums by other artists", () => {
		const other = { ...favorite, artistId: "someone-else" };
		expect(releasesToAnnounce(other, [release])).toEqual([]);
	});
});
