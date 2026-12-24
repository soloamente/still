import { describe, expect, test } from "bun:test";

import { parseCatalogItem } from "./cider-match";
import { explicitNotice, isSongBlocked, playableInCider } from "./explicit";

const clip = (songId: string, isExplicit: boolean) => ({
	songId,
	isExplicit,
	previewUrl: isExplicit ? null : "p",
	url: null,
});

describe("explicit songs", () => {
	const previews = {
		appleMusicUrl: null,
		songs: [clip("a", true), clip("b", false)],
		explicitAccess: "sign-in" as const,
	};

	test("are blocked only for people who may not hear them", () => {
		expect(isSongBlocked(previews, "a")).toBe(true);
		expect(isSongBlocked(previews, "b")).toBe(false);
		expect(isSongBlocked({ ...previews, explicitAccess: "allowed" }, "a")).toBe(
			false,
		);
	});

	test("say what to do next", () => {
		expect(explicitNotice("song", "sign-in").action?.label).toBe("Sign in");
		expect(explicitNotice("song", "birth-date").action).toMatchObject({
			label: "Add date of birth",
			href: "/me/settings/profile",
		});
		expect(explicitNotice("album", "under-18")).toEqual({
			text: "This album is explicit. You must be 18 or older to play it.",
		});
	});

	test("Cider says which songs are explicit", () => {
		const attributes = (name: string, contentRating?: string) => ({
			attributes: { name, artistName: "A", contentRating },
		});
		const item = parseCatalogItem({
			data: [
				{
					id: "9",
					...attributes("Album", "explicit"),
					relationships: {
						tracks: {
							data: [
								{ id: "1", ...attributes("One", "explicit") },
								{ id: "2", ...attributes("Two") },
							],
						},
					},
				},
			],
		});
		expect(item?.tracks.map(({ isExplicit }) => isExplicit)).toEqual([
			true,
			undefined,
		]);
	});

	test("Cider only gets the songs the person may hear", () => {
		const songs = [
			{ id: "1", isExplicit: true },
			{ id: "2", isExplicit: undefined },
		];
		expect(playableInCider(songs, "under-18").map(({ id }) => id)).toEqual([
			"2",
		]);
		expect(playableInCider(songs, "allowed")).toHaveLength(2);
		// The age couldn't be checked, so nothing explicit plays.
		expect(playableInCider(songs, null)).toHaveLength(1);
	});
});
