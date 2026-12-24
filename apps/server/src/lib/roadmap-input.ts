import { ROADMAP_STATUSES, type RoadmapStatus } from "@still/db";

/** Written for the person who sent the request, so routes can return it as is. */
export class RoadmapInputError extends Error {}

export const ROADMAP_LIMITS = {
	titleMin: 4,
	titleMax: 80,
	summaryMax: 200,
	detailsMax: 2000,
	areaMax: 30,
	noteMax: 1000,
	suggestionDetailsMax: 600,
	replyMax: 400,
} as const;

/** Statuses people can still vote on. Later ones keep their count. */
export const VOTABLE_STATUSES: readonly RoadmapStatus[] = [
	"exploring",
	"planned",
];

export function isVotable(status: RoadmapStatus): boolean {
	return VOTABLE_STATUSES.includes(status);
}

const PERIOD_PATTERN = /^(20\d{2})(?:-(early|mid|late))?$/;
const MONTH_PATTERN = /^20\d{2}-(0[1-9]|1[0-2])$/;
const PART_FIRST_MONTH = { early: 0, mid: 4, late: 8 } as const;

/** Months since year 0 for a period's first and last month. */
export function periodMonths(
	period: string,
): { first: number; last: number } | null {
	const match = PERIOD_PATTERN.exec(period);
	if (!match) return null;
	const year = Number(match[1]) * 12;
	const part = match[2] as keyof typeof PART_FIRST_MONTH | undefined;
	if (!part) return { first: year, last: year + 11 };
	const first = year + PART_FIRST_MONTH[part];
	return { first, last: first + 3 };
}

// Control characters, and marks that can flip or hide the text around them.
const UNSAFE_CHARS =
	// biome-ignore lint/suspicious/noControlCharactersInRegex: these are what it removes.
	/[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u200B\u200E\u200F\u2028-\u202E\u2060-\u2069\uFEFF]/g;

/** One line of plain text. */
export function cleanLine(raw: string): string {
	return raw
		.replace(/[\r\n\t]+/g, " ")
		.replace(UNSAFE_CHARS, "")
		.replace(/ {2,}/g, " ")
		.trim();
}

/** Plain text that keeps its paragraphs. */
export function cleanBlock(raw: string): string {
	return raw
		.replace(/\r\n?/g, "\n")
		.replace(/\t/g, " ")
		.replace(UNSAFE_CHARS, "")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}

function checkMax(value: string, max: number, name: string): string {
	if (value.length > max) {
		throw new RoadmapInputError(`${name} can be up to ${max} characters`);
	}
	return value;
}

function parseTitle(raw: string): string {
	const title = cleanLine(raw);
	if (title.length < ROADMAP_LIMITS.titleMin) {
		throw new RoadmapInputError(
			`Title needs at least ${ROADMAP_LIMITS.titleMin} characters`,
		);
	}
	return checkMax(title, ROADMAP_LIMITS.titleMax, "Title");
}

function optionalText(
	raw: string | null | undefined,
	max: number,
	name: string,
): string | null {
	return checkMax(cleanBlock(raw ?? ""), max, name) || null;
}

export function parseSuggestion(raw: {
	title: string;
	details?: string | null;
}): { title: string; details: string | null } {
	return {
		title: parseTitle(raw.title),
		details: optionalText(
			raw.details,
			ROADMAP_LIMITS.suggestionDetailsMax,
			"Explanation",
		),
	};
}

export function parseReplyNote(raw: string | null | undefined): string | null {
	return optionalText(raw, ROADMAP_LIMITS.replyMax, "Note");
}

export type RoadmapItemInput = {
	title: string;
	summary: string;
	details?: string | null;
	area?: string | null;
	status: string;
	startPeriod?: string | null;
	endPeriod?: string | null;
	releasedMonth?: string | null;
	staffNote?: string | null;
	sortOrder?: number;
	isPublished?: boolean;
};

export type RoadmapItemValues = {
	title: string;
	summary: string;
	details: string | null;
	area: string | null;
	status: RoadmapStatus;
	startPeriod: string | null;
	endPeriod: string | null;
	releasedMonth: string | null;
	staffNote: string | null;
	sortOrder: number;
	isPublished: boolean;
};

function parsePeriods(raw: RoadmapItemInput, status: RoadmapStatus) {
	// An idea has no date yet, whatever the form still holds.
	if (status === "exploring" || !raw.startPeriod) {
		if (status !== "exploring" && raw.endPeriod) {
			throw new RoadmapInputError("Pick a start period first");
		}
		return { startPeriod: null, endPeriod: null };
	}
	const start = periodMonths(raw.startPeriod);
	const end = raw.endPeriod ? periodMonths(raw.endPeriod) : start;
	if (!start || !end) throw new RoadmapInputError("That period isn't valid");
	if (end.first < start.first || end.last < start.last) {
		throw new RoadmapInputError("The end period is before the start");
	}
	const isSame = !raw.endPeriod || raw.endPeriod === raw.startPeriod;
	return {
		startPeriod: raw.startPeriod,
		endPeriod: isSame ? null : (raw.endPeriod ?? null),
	};
}

function parseReleasedMonth(
	raw: RoadmapItemInput,
	status: RoadmapStatus,
	now: Date,
): string | null {
	if (status !== "released") return null;
	const month = raw.releasedMonth || now.toISOString().slice(0, 7);
	if (!MONTH_PATTERN.test(month)) {
		throw new RoadmapInputError("That release month isn't valid");
	}
	return month;
}

/** Checks a whole feature: the editor always sends every field. */
export function parseRoadmapItem(
	raw: RoadmapItemInput,
	now = new Date(),
): RoadmapItemValues {
	const status = ROADMAP_STATUSES.find((id) => id === raw.status);
	if (!status) throw new RoadmapInputError("That status isn't valid");
	const summary = checkMax(
		cleanLine(raw.summary),
		ROADMAP_LIMITS.summaryMax,
		"Summary",
	);
	if (!summary) throw new RoadmapInputError("Add a one-sentence summary");
	return {
		title: parseTitle(raw.title),
		summary,
		details: optionalText(raw.details, ROADMAP_LIMITS.detailsMax, "Details"),
		area:
			checkMax(cleanLine(raw.area ?? ""), ROADMAP_LIMITS.areaMax, "Area") ||
			null,
		status,
		...parsePeriods(raw, status),
		releasedMonth: parseReleasedMonth(raw, status, now),
		staffNote: optionalText(
			raw.staffNote,
			ROADMAP_LIMITS.noteMax,
			"Private note",
		),
		sortOrder: Math.trunc(raw.sortOrder ?? 0),
		isPublished: raw.isPublished ?? false,
	};
}
