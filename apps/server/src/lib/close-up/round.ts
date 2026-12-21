import type { Clues } from "./clues";

export const MAX_TRIES = 5;

export type RoundEntry =
	| { kind: "skip" }
	| {
			kind: "guess";
			titleId: number;
			title: string;
			correct: boolean;
			/** Null on the right answer. */
			clues: Clues | null;
	  };

export type Round = { entries: RoundEntry[] };
export type RoundStatus = "playing" | "won" | "lost";

export const EMPTY_ROUND: Round = { entries: [] };

export function roundStatus(round: Round): RoundStatus {
	if (round.entries.some((e) => e.kind === "guess" && e.correct)) return "won";
	return round.entries.length >= MAX_TRIES ? "lost" : "playing";
}

export function addEntry(round: Round, entry: RoundEntry): Round {
	if (roundStatus(round) !== "playing") return round;
	return { entries: [...round.entries, entry] };
}

export function hasGuessed(round: Round, titleId: number): boolean {
	return round.entries.some((e) => e.kind === "guess" && e.titleId === titleId);
}

/** Fractions of the still, 0 to 1. Width and height share `size` because both are 16:9. */
export type ViewRect = { x: number; y: number; size: number };
export type FocusPoint = { x: number; y: number };

export const FULL_VIEW: ViewRect = { x: 0, y: 0, size: 1 };

export function viewRect(focus: FocusPoint, size: number): ViewRect {
	const place = (centre: number) =>
		Math.min(Math.max(centre - size / 2, 0), 1 - size);
	return { x: place(focus.x), y: place(focus.y), size };
}

const HOUR_MS = 60 * 60_000;
/** The last place on Earth to finish a day, and the first to start one. */
const FURTHEST_WEST_HOURS = -12;
const FURTHEST_EAST_HOURS = 14;

function dateAtOffset(now: number, hours: number): string {
	return new Date(now + hours * HOUR_MS).toISOString().slice(0, 10);
}

/** True while `date` (`YYYY-MM-DD`) is today in at least one time zone. */
export function isDateSomewhere(date: string, now: number): boolean {
	return (
		date >= dateAtOffset(now, FURTHEST_WEST_HOURS) &&
		date <= dateAtOffset(now, FURTHEST_EAST_HOURS)
	);
}

/** True once `date` has begun in at least one time zone. */
export function hasDateBegun(date: string, now: number): boolean {
	return date <= dateAtOffset(now, FURTHEST_EAST_HOURS);
}
