export const ROADMAP_STATUS_IDS = [
	"exploring",
	"planned",
	"in_progress",
	"released",
] as const;
export type RoadmapStatus = (typeof ROADMAP_STATUS_IDS)[number];

export const ROADMAP_STATUS_LABELS: Record<RoadmapStatus, string> = {
	exploring: "Exploring",
	planned: "Planned",
	in_progress: "In progress",
	released: "Released",
};

export type RoadmapItem = {
	id: string;
	title: string;
	summary: string;
	details: string | null;
	area: string | null;
	status: RoadmapStatus;
	/** `2027`, `2027-early`, `2027-mid` or `2027-late`. */
	startPeriod: string | null;
	endPeriod: string | null;
	/** `YYYY-MM`. */
	releasedMonth: string | null;
	votes: number;
	mergedIds: string[];
};

export type Roadmap = { updatedAt: string | null; items: RoadmapItem[] };

/** Months counted from year 0, so spans subtract cleanly across years. */
export type MonthSpan = { first: number; last: number };

const PARTS = {
	early: { offset: 0, label: "Early" },
	mid: { offset: 4, label: "Mid" },
	late: { offset: 8, label: "Late" },
} as const;
const MONTHS_IN_PART = 4;

function parsePeriod(period: string) {
	const match = /^(20\d{2})(?:-(early|mid|late))?$/.exec(period);
	if (!match) return null;
	return {
		year: Number(match[1]),
		part: match[2] as keyof typeof PARTS | undefined,
	};
}

export function periodSpan(period: string): MonthSpan | null {
	const parsed = parsePeriod(period);
	if (!parsed) return null;
	const january = parsed.year * 12;
	if (!parsed.part) return { first: january, last: january + 11 };
	const first = january + PARTS[parsed.part].offset;
	return { first, last: first + MONTHS_IN_PART - 1 };
}

export function periodLabel(period: string): string {
	const parsed = parsePeriod(period);
	if (!parsed) return period;
	return parsed.part
		? `${PARTS[parsed.part].label} ${parsed.year}`
		: String(parsed.year);
}

export function monthLabel(month: number, style: "long" | "short" = "long") {
	return new Intl.DateTimeFormat("en-US", {
		month: style,
		timeZone: "UTC",
	}).format(new Date(Date.UTC(2000, month % 12, 1)));
}

/** "January to April", for the line under "Early 2027". */
export function periodMonthsLabel(period: string): string | null {
	const span = periodSpan(period);
	if (!span || !parsePeriod(period)?.part) return null;
	return `${monthLabel(span.first)} to ${monthLabel(span.last)}`;
}

function parseMonth(value: string | null): number | null {
	const match = /^(20\d{2})-(0[1-9]|1[0-2])$/.exec(value ?? "");
	return match ? Number(match[1]) * 12 + Number(match[2]) - 1 : null;
}

/** The dates as people read them: "Early 2027 to Mid 2027", "No date yet". */
export function itemDateLabel(
	item: Pick<
		RoadmapItem,
		"status" | "startPeriod" | "endPeriod" | "releasedMonth"
	>,
): string {
	if (item.status === "released") {
		const month = parseMonth(item.releasedMonth);
		return month === null
			? "Released"
			: `${monthLabel(month)} ${Math.floor(month / 12)}`;
	}
	if (!item.startPeriod) return "No date yet";
	const start = periodLabel(item.startPeriod);
	return item.endPeriod ? `${start} to ${periodLabel(item.endPeriod)}` : start;
}

/** Where a feature sits on the timeline; null without a date. */
export function itemSpan(item: RoadmapItem): MonthSpan | null {
	const start = item.startPeriod ? periodSpan(item.startPeriod) : null;
	if (item.status === "released") {
		const month = parseMonth(item.releasedMonth);
		if (month === null) return start;
		return { first: Math.min(start?.first ?? month, month), last: month };
	}
	if (!start) return null;
	const end = item.endPeriod ? periodSpan(item.endPeriod) : null;
	return { first: start.first, last: Math.max(start.last, end?.last ?? 0) };
}

export function isVotable(status: RoadmapStatus): boolean {
	return status === "exploring" || status === "planned";
}

export function votesLabel(votes: number): string {
	return `${votes.toLocaleString("en-US")} ${votes === 1 ? "vote" : "votes"}`;
}

export type RoadmapGroup = {
	/** The period, or `none` for features without a date. */
	id: string;
	label: string;
	months: string | null;
	items: RoadmapItem[];
};

const NO_DATE = "none";

/** Groups by when a feature should arrive, soonest first; undated ones last. */
export function groupByPeriod(items: readonly RoadmapItem[]): RoadmapGroup[] {
	const groups = new Map<string, RoadmapItem[]>();
	for (const item of items) {
		if (item.status === "released") continue;
		const id = item.endPeriod ?? item.startPeriod ?? NO_DATE;
		groups.set(id, [...(groups.get(id) ?? []), item]);
	}
	const span = (id: string) =>
		periodSpan(id) ?? {
			first: Number.POSITIVE_INFINITY,
			last: Number.POSITIVE_INFINITY,
		};
	return [...groups]
		.sort(([a], [b]) => {
			if (a === b) return 0;
			if (a === NO_DATE) return 1;
			if (b === NO_DATE) return -1;
			// "Late 2027" before the vaguer "2027".
			return span(a).last - span(b).last || span(b).first - span(a).first;
		})
		.map(([id, grouped]) => ({
			id,
			label: id === NO_DATE ? "No date yet" : periodLabel(id),
			months: periodMonthsLabel(id),
			items: grouped,
		}));
}

/** Newest release first. */
export function releasedItems(items: readonly RoadmapItem[]): RoadmapItem[] {
	return items
		.filter((item) => item.status === "released")
		.sort((a, b) =>
			(b.releasedMonth ?? "").localeCompare(a.releasedMonth ?? ""),
		);
}

export type TimelineBar = {
	item: RoadmapItem;
	/** Share of the whole chart, 0 to 1. */
	left: number;
	width: number;
};

export type Timeline = {
	/** First month shown, always a January. */
	start: number;
	months: number;
	/** Position of today, 0 to 1. */
	today: number;
	bars: TimelineBar[];
	undated: RoadmapItem[];
};

/** Whole years from the earliest feature (or today) to the latest. */
export function buildTimeline(
	items: readonly RoadmapItem[],
	now: Date,
): Timeline {
	const placed = items.flatMap((item) => {
		const span = itemSpan(item);
		return span ? [{ item, span }] : [];
	});
	const thisMonth = now.getUTCFullYear() * 12 + now.getUTCMonth();
	const firsts = placed.map(({ span }) => span.first);
	const lasts = placed.map(({ span }) => span.last);
	const start = Math.floor(Math.min(thisMonth, ...firsts) / 12) * 12;
	const end = (Math.floor(Math.max(thisMonth, ...lasts) / 12) + 1) * 12;
	const months = end - start;
	const daysInMonth = new Date(
		Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0),
	).getUTCDate();
	const monthShare = (now.getUTCDate() - 1) / daysInMonth;
	return {
		start,
		months,
		today: (thisMonth - start + monthShare) / months,
		bars: [...placed]
			.sort((a, b) => a.span.first - b.span.first || a.span.last - b.span.last)
			.map(({ item, span }) => ({
				item,
				left: (span.first - start) / months,
				width: (span.last - span.first + 1) / months,
			})),
		undated: items.filter((item) => itemSpan(item) === null),
	};
}

/** Finds a feature by id, following features that were merged into another. */
export function findRoadmapItem(
	items: readonly RoadmapItem[],
	id: string | null,
): RoadmapItem | null {
	if (!id) return null;
	return (
		items.find((item) => item.id === id) ??
		items.find((item) => item.mergedIds.includes(id)) ??
		null
	);
}

const MIN_WORD = 3;

/** Features that share words with what someone is typing, best match first. */
export function matchingItems(
	items: readonly RoadmapItem[],
	typed: string,
	limit = 3,
): RoadmapItem[] {
	const words = [
		...new Set(
			typed
				.toLowerCase()
				.split(/[^\p{L}\p{N}]+/u)
				.filter((word) => word.length >= MIN_WORD),
		),
	];
	if (words.length === 0) return [];
	return items
		.map((item) => {
			const title = item.title.toLowerCase();
			const rest = `${item.summary} ${item.area ?? ""}`.toLowerCase();
			const score = words.reduce(
				(sum, word) =>
					sum + (title.includes(word) ? 2 : rest.includes(word) ? 1 : 0),
				0,
			);
			return { item, score };
		})
		.filter(({ score }) => score >= Math.min(2, words.length))
		.sort((a, b) => b.score - a.score)
		.slice(0, limit)
		.map(({ item }) => item);
}
