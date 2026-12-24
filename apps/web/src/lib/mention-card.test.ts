import { describe, expect, test } from "bun:test";

import {
	memberMentionCard,
	personMentionCard,
	seasonProgress,
	titleMentionCard,
} from "@/lib/mention-card";

const SEASONS = [
	{ season_number: 0, episode_count: 1 },
	{ season_number: 1, episode_count: 9 },
	{ season_number: 2, episode_count: 10 },
	{ season_number: 3, episode_count: 0 },
];

function episodes(seasonNumber: number, count: number) {
	return Array.from({ length: count }, (_, index) => ({
		seasonNumber,
		episodeNumber: index + 1,
	}));
}

describe("titleMentionCard", () => {
	test("keeps the title, year, art and community score", () => {
		const card = titleMentionCard("Dune", {
			title: "Dune: Part Two",
			year: 2024,
			posterPath: "/poster.jpg",
			backdropPath: "/still.jpg",
			community: { averageRating: 9.366, ratingsCount: 3 },
		});

		expect(card).toEqual({
			kind: "title",
			title: "Dune: Part Two",
			year: "2024",
			posterUrl: "https://image.tmdb.org/t/p/w185/poster.jpg",
			backdropUrl: "https://image.tmdb.org/t/p/w780/still.jpg",
			score: "9.4",
			progress: null,
		});
	});

	test("leaves the score out when nobody has rated it", () => {
		const card = titleMentionCard("Severance", {
			title: "Severance",
			community: { averageRating: null, ratingsCount: 0 },
		});

		expect(card.score).toBeNull();
	});

	test("falls back to the written name when the payload is unusable", () => {
		const card = titleMentionCard("Dune", null);

		expect(card.title).toBe("Dune");
		expect(card.backdropUrl).toBeNull();
	});
});

describe("seasonProgress", () => {
	test("counts the season the next episode is in", () => {
		const progress = seasonProgress(
			{
				watchedEpisodes: [...episodes(1, 9), ...episodes(2, 7)],
				nextEpisode: { seasonNumber: 2, episodeNumber: 8 },
			},
			SEASONS,
		);

		expect(progress).toEqual({ seasonNumber: 2, watched: 7, total: 10 });
	});

	test("shows the last watched season once everything is watched", () => {
		const progress = seasonProgress(
			{
				watchedEpisodes: [...episodes(1, 9), ...episodes(2, 10)],
				nextEpisode: null,
			},
			SEASONS,
		);

		expect(progress).toEqual({ seasonNumber: 2, watched: 10, total: 10 });
	});

	test("counts a rewatched episode once", () => {
		const progress = seasonProgress(
			{
				watchedEpisodes: [...episodes(1, 2), ...episodes(1, 2)],
				nextEpisode: null,
			},
			SEASONS,
		);

		expect(progress?.watched).toBe(2);
	});

	test("shows nothing before the first episode or without an episode count", () => {
		expect(
			seasonProgress({ watchedEpisodes: [], nextEpisode: null }, SEASONS),
		).toBeNull();
		expect(
			seasonProgress(
				{ watchedEpisodes: episodes(3, 1), nextEpisode: null },
				SEASONS,
			),
		).toBeNull();
	});
});

describe("personMentionCard", () => {
	test("leads with the best-known work, not the newest", () => {
		const card = personMentionCard("Timothée", {
			person: { name: "Timothée Chalamet", profileUrl: "https://x/p.jpg" },
			filmography: [
				{ posterUrl: "https://x/upcoming.jpg", prominence: 0 },
				{ posterUrl: "https://x/wonka.jpg", prominence: 40 },
				{ posterUrl: null, prominence: 900 },
				{ posterUrl: "https://x/dune.jpg", prominence: 100 },
				{ posterUrl: "https://x/bones.jpg", prominence: 10 },
			],
		});

		expect(card.name).toBe("Timothée Chalamet");
		expect(card.posterUrls).toEqual([
			"https://x/dune.jpg",
			"https://x/wonka.jpg",
			"https://x/bones.jpg",
		]);
	});
});

describe("memberMentionCard", () => {
	const PAYLOAD = {
		user: { id: "u1", image: "https://cdn.example/a.png" },
		profile: {
			displayName: "Anselmo V",
			bio: "  I wish my eyes could take pictures. ",
			bannerUrl: "https://cdn.example/b.png",
			planTier: "immersed",
			staffRole: null,
			tasteSignature: {
				archetype: "eclectic",
				pillLabel: "Dramatist",
				confidence: "high",
			},
		},
		stats: { followers: 1240, following: 18 },
		filmographyCounts: { movies: 323, tv: 90 },
		gameCounts: { games: 5 },
		isFollowing: true,
		showcaseResolved: {
			items: [
				{ posterPath: "/one.jpg" },
				{ posterPath: "https://images.igdb.com/two.jpg" },
				{ posterPath: null },
			],
		},
	};

	test("says who the member is and what stands for them", () => {
		const card = memberMentionCard("Anselmo", "adgv", PAYLOAD);

		expect(card).toMatchObject({
			kind: "member",
			name: "Anselmo V",
			handle: "adgv",
			userId: "u1",
			bio: "I wish my eyes could take pictures.",
			taste: "Dramatist",
			isFollowing: true,
			isPrivate: false,
			posterUrls: [
				"https://image.tmdb.org/t/p/w185/one.jpg",
				"https://images.igdb.com/two.jpg",
			],
		});
		expect(card.bannerUrl).toContain("/api/profiles/banner/adgv");
	});

	test("counts what they track, most first, then followers", () => {
		const { stats } = memberMentionCard("Anselmo", "adgv", PAYLOAD);

		expect(stats).toEqual([
			{ value: "323", label: "films" },
			{ value: "90", label: "shows" },
			{ value: "1.2K", label: "followers" },
		]);
	});

	test("leads with the taste match when there is enough in common", () => {
		const overlap = {
			overlap: { compatibilityPercent: 81.6, ratedOverlap: 9 },
		};
		const { stats } = memberMentionCard("Anselmo", "adgv", PAYLOAD, overlap);

		expect(stats).toEqual([
			{ value: "82%", label: "match" },
			{ value: "323", label: "films" },
			{ value: "90", label: "shows" },
		]);
	});

	test("leaves out a match with no titles rated by both", () => {
		const overlap = { overlap: { compatibilityPercent: 50, ratedOverlap: 0 } };
		const { stats } = memberMentionCard("Anselmo", "adgv", PAYLOAD, overlap);

		expect(stats[0]?.label).toBe("films");
	});

	test("skips empty counts and uses the singular for one", () => {
		const { stats } = memberMentionCard("av", "ass", {
			...PAYLOAD,
			stats: { followers: 0 },
			filmographyCounts: { movies: 1, tv: 0 },
			gameCounts: { games: 3 },
		});

		expect(stats).toEqual([
			{ value: "3", label: "games" },
			{ value: "1", label: "film" },
		]);
	});

	test("hides a taste label the profile would not show yet", () => {
		const card = memberMentionCard("av", "ass", {
			profile: { tasteSignature: { archetype: "forming", confidence: "low" } },
		});

		expect(card.taste).toBeNull();
	});

	test("says a private profile is private and keeps the rest out", () => {
		const card = memberMentionCard("Anselmo", "adgv", {
			error: "This profile is private",
			code: "PROFILE_PRIVATE",
		});

		expect(card).toMatchObject({
			name: "Anselmo",
			isPrivate: true,
			userId: null,
			bio: null,
			bannerUrl: null,
			stats: [],
			posterUrls: [],
		});
	});

	test("falls back to the name when the profile is gone", () => {
		const card = memberMentionCard("Anselmo", "adgv", null);

		expect(card).toMatchObject({
			name: "Anselmo",
			isPrivate: false,
			stats: [],
		});
	});
});
