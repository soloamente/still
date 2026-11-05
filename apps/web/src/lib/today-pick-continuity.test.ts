import { describe, expect, test } from "bun:test";

import type { TasteMatchMovie } from "./taste-matched-discovery";
import {
	clearTodayPickContinuity,
	markTodayPickContinuityCompleted,
	readTodayPickContinuity,
	skipTodayPickContinuity,
	skipTodayPickOnMatchingPins,
	TODAY_PICK_CONTINUITY_KEY,
	TODAY_PICK_CONTINUITY_TTL_MS,
	type TodayPickContinuityStorage,
	todayPickDetailCue,
	writeTodayPickContinuity,
} from "./today-pick-continuity";

function memoryStorage(): TodayPickContinuityStorage & {
	map: Map<string, string>;
} {
	const map = new Map<string, string>();
	return {
		map,
		getItem: (key) => map.get(key) ?? null,
		setItem: (key, value) => {
			map.set(key, value);
		},
		removeItem: (key) => {
			map.delete(key);
		},
	};
}

const film: TasteMatchMovie = {
	tmdbId: 603,
	title: "The Matrix",
	posterPath: "/p.jpg",
	backdropPath: "/b.jpg",
	year: 1999,
};
const reason = "Because you gravitate toward sci-fi";

describe("today pick continuity", () => {
	test("write → read round-trips the pick and reason", () => {
		const storage = memoryStorage();
		writeTodayPickContinuity(
			{ film, reason, dayKey: "2026-10-04" },
			{ storage, now: 1_000 },
		);
		expect(
			readTodayPickContinuity({
				storage,
				now: 2_000,
				dayKey: "2026-10-04",
			}),
		).toEqual({
			tmdbId: 603,
			mediaKind: "movie",
			reason,
			film,
			setAt: 1_000,
			completedVia: null,
			pendingLogId: null,
			dayKey: "2026-10-04",
			skippedIds: [],
			skippedTitles: [],
		});
	});

	test("pendingLogId round-trips; explicit null clears it; a different film does not keep it", () => {
		const storage = memoryStorage();
		writeTodayPickContinuity(
			{ film, reason, dayKey: "2026-10-04", pendingLogId: "log-1" },
			{ storage, now: 1_000 },
		);
		expect(
			readTodayPickContinuity({
				storage,
				now: 2_000,
				dayKey: "2026-10-04",
			})?.pendingLogId,
		).toBe("log-1");

		// Same film, omitted pendingLogId keeps the in-progress rating step.
		writeTodayPickContinuity(
			{ film, reason, dayKey: "2026-10-04" },
			{ storage, now: 3_000 },
		);
		expect(
			readTodayPickContinuity({
				storage,
				now: 3_000,
				dayKey: "2026-10-04",
			})?.pendingLogId,
		).toBe("log-1");

		writeTodayPickContinuity(
			{ film, reason, dayKey: "2026-10-04", pendingLogId: null },
			{ storage, now: 4_000 },
		);
		expect(
			readTodayPickContinuity({
				storage,
				now: 4_000,
				dayKey: "2026-10-04",
			})?.pendingLogId,
		).toBeNull();

		writeTodayPickContinuity(
			{ film, reason, dayKey: "2026-10-04", pendingLogId: "log-2" },
			{ storage, now: 5_000 },
		);
		const otherFilm: TasteMatchMovie = {
			...film,
			tmdbId: 604,
			title: "Other",
		};
		writeTodayPickContinuity(
			{ film: otherFilm, reason, dayKey: "2026-10-04" },
			{ storage, now: 6_000 },
		);
		expect(
			readTodayPickContinuity({
				storage,
				now: 6_000,
				dayKey: "2026-10-04",
			})?.pendingLogId,
		).toBeNull();
	});

	test("missing or non-string pendingLogId parses as null", () => {
		const storage = memoryStorage();
		storage.setItem(
			TODAY_PICK_CONTINUITY_KEY,
			JSON.stringify({
				tmdbId: 603,
				mediaKind: "movie",
				reason,
				film,
				setAt: 0,
				completedVia: null,
				dayKey: "2026-10-04",
				skippedIds: [],
			}),
		);
		expect(
			readTodayPickContinuity({
				storage,
				now: 0,
				dayKey: "2026-10-04",
			})?.pendingLogId,
		).toBeNull();

		storage.setItem(
			TODAY_PICK_CONTINUITY_KEY,
			JSON.stringify({
				tmdbId: 603,
				mediaKind: "movie",
				reason,
				film,
				setAt: 0,
				completedVia: null,
				pendingLogId: 12,
				dayKey: "2026-10-04",
				skippedIds: [],
			}),
		);
		expect(
			readTodayPickContinuity({
				storage,
				now: 0,
				dayKey: "2026-10-04",
			})?.pendingLogId,
		).toBeNull();
	});

	test("explicit completedVia override including null replaces the preserved value", () => {
		const storage = memoryStorage();
		writeTodayPickContinuity(
			{ film, reason, dayKey: "2026-10-04" },
			{ storage, now: 0 },
		);
		markTodayPickContinuityCompleted(603, "diary", { storage, now: 0 });
		writeTodayPickContinuity(
			{ film, reason, dayKey: "2026-10-04" },
			{ storage, now: 1 },
		);
		expect(readTodayPickContinuity({ storage, now: 1 })?.completedVia).toBe(
			"diary",
		);

		writeTodayPickContinuity(
			{ film, reason, dayKey: "2026-10-04", completedVia: null },
			{ storage, now: 2 },
		);
		expect(
			readTodayPickContinuity({ storage, now: 2 })?.completedVia,
		).toBeNull();
	});

	test("expired or malformed entries read as null and are removed", () => {
		const storage = memoryStorage();
		writeTodayPickContinuity({ film, reason }, { storage, now: 0 });
		expect(
			readTodayPickContinuity({
				storage,
				now: TODAY_PICK_CONTINUITY_TTL_MS + 1,
			}),
		).toBeNull();
		expect(storage.map.has(TODAY_PICK_CONTINUITY_KEY)).toBe(false);

		storage.setItem(TODAY_PICK_CONTINUITY_KEY, "{not json");
		expect(readTodayPickContinuity({ storage, now: 0 })).toBeNull();
		storage.setItem(TODAY_PICK_CONTINUITY_KEY, JSON.stringify({ tmdbId: "x" }));
		expect(readTodayPickContinuity({ storage, now: 0 })).toBeNull();
	});

	test("clear removes the entry", () => {
		const storage = memoryStorage();
		writeTodayPickContinuity(
			{ film, reason, dayKey: "2026-10-04" },
			{ storage, now: 0 },
		);
		clearTodayPickContinuity({ storage, now: 0 });
		expect(
			readTodayPickContinuity({ storage, now: 0, dayKey: "2026-10-04" }),
		).toBeNull();
	});

	test("completion marks only the matching title; diary outranks watchlist", () => {
		const storage = memoryStorage();
		writeTodayPickContinuity(
			{ film, reason, dayKey: "2026-10-04" },
			{ storage, now: 0 },
		);

		markTodayPickContinuityCompleted(999, "diary", { storage, now: 0 });
		expect(
			readTodayPickContinuity({ storage, now: 0 })?.completedVia,
		).toBeNull();

		markTodayPickContinuityCompleted(603, "diary", { storage, now: 0 });
		markTodayPickContinuityCompleted(603, "watchlist", { storage, now: 0 });
		expect(readTodayPickContinuity({ storage, now: 0 })?.completedVia).toBe(
			"diary",
		);
	});

	test("watchlist completion upgrades to diary later", () => {
		const storage = memoryStorage();
		writeTodayPickContinuity(
			{ film, reason, dayKey: "2026-10-04" },
			{ storage, now: 0 },
		);
		markTodayPickContinuityCompleted(603, "watchlist", { storage, now: 0 });
		markTodayPickContinuityCompleted(603, "diary", { storage, now: 0 });
		expect(readTodayPickContinuity({ storage, now: 0 })?.completedVia).toBe(
			"diary",
		);
	});

	test("no storage (SSR / blocked) is a quiet no-op", () => {
		expect(() =>
			writeTodayPickContinuity({ film, reason }, { storage: null }),
		).not.toThrow();
		expect(readTodayPickContinuity({ storage: null })).toBeNull();
	});

	test("tv and movie picks do not overwrite each other", () => {
		const storage = memoryStorage();
		const film = {
			tmdbId: 603,
			title: "The Matrix",
			posterPath: null,
			year: 1999,
		};
		const show = {
			tmdbId: 1399,
			title: "Game of Thrones",
			posterPath: null,
			year: 2011,
		};
		writeTodayPickContinuity(
			{ film, reason: "films", dayKey: "2026-10-04" },
			{ storage, now: 0 },
		);
		writeTodayPickContinuity(
			{
				film: show,
				reason: "shows",
				media: "tv",
				dayKey: "2026-10-04",
			},
			{ storage, now: 0 },
		);
		expect(
			readTodayPickContinuity({ storage, now: 0, dayKey: "2026-10-04" })
				?.tmdbId,
		).toBe(603);
		expect(
			readTodayPickContinuity({
				storage,
				now: 0,
				media: "tv",
				dayKey: "2026-10-04",
			})?.tmdbId,
		).toBe(1399);
		expect(storage.map.has("still:today-pick:v1")).toBe(true);
		expect(storage.map.has("still:today-pick:v1:tv")).toBe(true);
		expect(storage.map.has("still:today-pick:v1:movie")).toBe(false);
	});

	test("a stored dayKey from yesterday is dropped", () => {
		const storage = memoryStorage();
		writeTodayPickContinuity(
			{ film, reason, dayKey: "2026-10-03", skippedIds: [1] },
			{ storage, now: 1_000 },
		);
		expect(
			readTodayPickContinuity({
				storage,
				now: 2_000,
				dayKey: "2026-10-04",
			}),
		).toBeNull();
		expect(storage.map.has(TODAY_PICK_CONTINUITY_KEY)).toBe(false);
	});

	test("today's pin survives well past the old two-hour TTL", () => {
		const storage = memoryStorage();
		writeTodayPickContinuity(
			{ film, reason, dayKey: "2026-10-04", skippedIds: [] },
			{ storage, now: 0 },
		);
		expect(
			readTodayPickContinuity({
				storage,
				now: TODAY_PICK_CONTINUITY_TTL_MS + 1,
				dayKey: "2026-10-04",
			})?.tmdbId,
		).toBe(603);
	});

	test("completing a show does not complete the film pick", () => {
		const storage = memoryStorage();
		const film = {
			tmdbId: 1399,
			title: "A film",
			posterPath: null,
			year: 2011,
		};
		const show = {
			tmdbId: 1399,
			title: "A show",
			posterPath: null,
			year: 2011,
		};
		writeTodayPickContinuity(
			{ film, reason: "films", dayKey: "2026-10-04" },
			{ storage, now: 0 },
		);
		writeTodayPickContinuity(
			{
				film: show,
				reason: "shows",
				media: "tv",
				dayKey: "2026-10-04",
			},
			{ storage, now: 0 },
		);
		markTodayPickContinuityCompleted(1399, "diary", {
			storage,
			now: 0,
			media: "tv",
		});
		expect(
			readTodayPickContinuity({ storage, now: 0 })?.completedVia,
		).toBeNull();
		expect(
			readTodayPickContinuity({ storage, now: 0, media: "tv" })?.completedVia,
		).toBe("diary");
	});

	test("writing both does not replace the film or series pin", () => {
		const storage = memoryStorage();
		const show = {
			tmdbId: 1399,
			title: "Game of Thrones",
			posterPath: null,
			year: 2011,
		};
		writeTodayPickContinuity(
			{ film, reason: "films", dayKey: "2026-10-04" },
			{ storage, now: 0 },
		);
		writeTodayPickContinuity(
			{
				film: show,
				reason: "shows",
				media: "tv",
				dayKey: "2026-10-04",
			},
			{ storage, now: 0 },
		);
		const filmsPin = storage.map.get("still:today-pick:v1");
		const seriesPin = storage.map.get("still:today-pick:v1:tv");

		writeTodayPickContinuity(
			{ film, reason: "both", media: "both", dayKey: "2026-10-04" },
			{ storage, now: 0 },
		);

		expect(storage.map.get("still:today-pick:v1")).toBe(filmsPin);
		expect(storage.map.get("still:today-pick:v1:tv")).toBe(seriesPin);
		expect(storage.map.has("still:today-pick:v1:both")).toBe(true);
		expect(
			readTodayPickContinuity({
				storage,
				now: 0,
				media: "both",
				dayKey: "2026-10-04",
			})?.tmdbId,
		).toBe(603);
	});

	test("a film skip lands on the film pin and the both pin, not the series pin", () => {
		const storage = memoryStorage();
		const sharedId = 603;
		const show = {
			tmdbId: sharedId,
			title: "A show",
			posterPath: null,
			year: 2011,
		};
		writeTodayPickContinuity(
			{ film, reason: "films", dayKey: "2026-10-04" },
			{ storage, now: 0 },
		);
		writeTodayPickContinuity(
			{
				film: show,
				reason: "shows",
				media: "tv",
				dayKey: "2026-10-04",
			},
			{ storage, now: 0 },
		);
		writeTodayPickContinuity(
			{ film, reason: "both", media: "both", dayKey: "2026-10-04" },
			{ storage, now: 0 },
		);

		skipTodayPickOnMatchingPins(sharedId, "movie", {
			storage,
			now: 0,
			dayKey: "2026-10-04",
		});

		expect(
			readTodayPickContinuity({
				storage,
				now: 0,
				dayKey: "2026-10-04",
			})?.skippedIds,
		).toEqual([sharedId]);
		expect(
			readTodayPickContinuity({
				storage,
				now: 0,
				media: "both",
				dayKey: "2026-10-04",
			})?.skippedIds,
		).toEqual([sharedId]);
		expect(
			readTodayPickContinuity({
				storage,
				now: 0,
				media: "tv",
				dayKey: "2026-10-04",
			})?.skippedIds,
		).toEqual([]);
	});

	test("a both pin keeps a film skip when the same id is rewritten as a show, then records the show skip once", () => {
		const storage = memoryStorage();
		const sharedId = 603;
		const show: TasteMatchMovie = {
			tmdbId: sharedId,
			title: "A show",
			posterPath: null,
			year: 2011,
			mediaKind: "tv",
		};
		writeTodayPickContinuity(
			{ film, reason: "both", media: "both", dayKey: "2026-10-04" },
			{ storage, now: 0 },
		);
		skipTodayPickContinuity(sharedId, {
			storage,
			now: 0,
			media: "both",
			dayKey: "2026-10-04",
		});
		writeTodayPickContinuity(
			{
				film: show,
				reason: "both",
				media: "both",
				dayKey: "2026-10-04",
				skippedIds: [sharedId],
			},
			{ storage, now: 1 },
		);

		expect(
			readTodayPickContinuity({
				storage,
				now: 1,
				media: "both",
				dayKey: "2026-10-04",
			})?.skippedTitles,
		).toEqual([{ tmdbId: sharedId, mediaKind: "movie" }]);

		skipTodayPickContinuity(sharedId, {
			storage,
			now: 1,
			media: "both",
			dayKey: "2026-10-04",
		});
		const afterShowSkip = readTodayPickContinuity({
			storage,
			now: 1,
			media: "both",
			dayKey: "2026-10-04",
		});
		expect(afterShowSkip?.skippedIds).toEqual([sharedId]);
		expect(afterShowSkip?.skippedTitles).toEqual([
			{ tmdbId: sharedId, mediaKind: "movie" },
			{ tmdbId: sharedId, mediaKind: "tv" },
		]);
	});

	test("rewriting a both pin from a completed film to a show with the same id clears completedVia", () => {
		const storage = memoryStorage();
		const sharedId = 603;
		const show: TasteMatchMovie = {
			tmdbId: sharedId,
			title: "A show",
			posterPath: null,
			year: 2011,
			mediaKind: "tv",
		};
		writeTodayPickContinuity(
			{
				film,
				reason: "both",
				media: "both",
				dayKey: "2026-10-04",
				completedVia: "diary",
			},
			{ storage, now: 0 },
		);
		writeTodayPickContinuity(
			{
				film: show,
				reason: "both",
				media: "both",
				dayKey: "2026-10-04",
			},
			{ storage, now: 1 },
		);
		expect(
			readTodayPickContinuity({
				storage,
				now: 1,
				media: "both",
				dayKey: "2026-10-04",
			})?.completedVia,
		).toBeNull();
	});
});

describe("todayPickDetailCue", () => {
	const entry = {
		tmdbId: 603,
		mediaKind: "movie" as const,
		reason,
		film,
		setAt: 0,
		completedVia: null,
		pendingLogId: null,
		dayKey: "2026-10-04",
		skippedIds: [] as number[],
		skippedTitles: [],
	};

	test("cue only for the same film", () => {
		expect(todayPickDetailCue(entry, "movie", 603)).toEqual({ reason });
		expect(todayPickDetailCue(entry, "movie", 604)).toBeNull();
		expect(todayPickDetailCue(entry, "tv", 603)).toBeNull();
		expect(todayPickDetailCue(null, "movie", 603)).toBeNull();
	});
});
