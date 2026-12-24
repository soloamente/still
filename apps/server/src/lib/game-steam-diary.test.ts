import { describe, expect, test } from "bun:test";
import {
	shouldAskAboutSteamGame,
	steamPlaytimeHours,
	suggestSteamDiaryStatus,
} from "./game-steam-diary";

const NOW = new Date("2026-11-27T12:00:00Z");
const daysAgo = (days: number) =>
	new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);

describe("suggestSteamDiaryStatus", () => {
	test("under an hour is not a diary entry", () => {
		expect(
			suggestSteamDiaryStatus({
				playtimeMinutes: 59,
				lastPlayedAt: daysAgo(1),
				mainStoryHours: null,
				now: NOW,
			}),
		).toBeNull();
	});

	test("playtime past the main-story time to beat reads as finished", () => {
		expect(
			suggestSteamDiaryStatus({
				playtimeMinutes: 30 * 60,
				lastPlayedAt: daysAgo(2),
				mainStoryHours: 25,
				now: NOW,
			}),
		).toBe("finished");
	});

	test("played in the last two weeks reads as playing", () => {
		expect(
			suggestSteamDiaryStatus({
				playtimeMinutes: 5 * 60,
				lastPlayedAt: daysAgo(3),
				mainStoryHours: 25,
				now: NOW,
			}),
		).toBe("playing");
	});

	test("not opened for months and short of time to beat reads as dropped", () => {
		expect(
			suggestSteamDiaryStatus({
				playtimeMinutes: 5 * 60,
				lastPlayedAt: daysAgo(200),
				mainStoryHours: 25,
				now: NOW,
			}),
		).toBe("dropped");
	});

	test("in between, or with no last-played date, falls back to playing", () => {
		expect(
			suggestSteamDiaryStatus({
				playtimeMinutes: 5 * 60,
				lastPlayedAt: daysAgo(40),
				mainStoryHours: null,
				now: NOW,
			}),
		).toBe("playing");
		expect(
			suggestSteamDiaryStatus({
				playtimeMinutes: 5 * 60,
				lastPlayedAt: null,
				mainStoryHours: null,
				now: NOW,
			}),
		).toBe("playing");
	});
});

describe("shouldAskAboutSteamGame", () => {
	test("asks about games never answered", () => {
		expect(
			shouldAskAboutSteamGame({
				suggestion: "playing",
				decision: null,
				decidedStatus: null,
			}),
		).toBe(true);
	});

	test("a skip is not asked again while the guess stays the same", () => {
		expect(
			shouldAskAboutSteamGame({
				suggestion: "playing",
				decision: "skipped",
				decidedStatus: "playing",
			}),
		).toBe(false);
	});

	test("a skip is asked again once the game now reads as finished", () => {
		expect(
			shouldAskAboutSteamGame({
				suggestion: "finished",
				decision: "skipped",
				decidedStatus: "playing",
			}),
		).toBe(true);
		expect(
			shouldAskAboutSteamGame({
				suggestion: "finished",
				decision: "skipped",
				decidedStatus: "finished",
			}),
		).toBe(false);
	});

	test("imported games and games with no guess are never asked", () => {
		expect(
			shouldAskAboutSteamGame({
				suggestion: "finished",
				decision: "imported",
				decidedStatus: "playing",
			}),
		).toBe(false);
		expect(
			shouldAskAboutSteamGame({
				suggestion: null,
				decision: null,
				decidedStatus: null,
			}),
		).toBe(false);
	});
});

describe("helpers", () => {
	test("rounds playtime to one decimal hour", () => {
		expect(steamPlaytimeHours(125)).toBe(2.1);
	});
});
