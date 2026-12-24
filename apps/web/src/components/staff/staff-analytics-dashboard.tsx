"use client";

import { cn } from "@still/ui/lib/utils";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";

import { api } from "@/lib/api";
import { errorMessage } from "@/lib/staff-error-message";

import {
	StaffTable,
	type StaffTableColumn,
	StaffTableNote,
	StaffTableRow,
} from "./staff-table";
import {
	STAFF_FILTER_BAND_CLASSNAME,
	StaffTextFilter,
} from "./staff-text-filter";

type RangeId = "7" | "30" | "90";
type OverviewView = "days" | "pages" | "sources" | "audience";

const VIEW_OPTIONS = [
	{ id: "days", label: "Days" },
	{ id: "pages", label: "Pages" },
	{ id: "sources", label: "Sources" },
	{ id: "audience", label: "Audience" },
] as const satisfies readonly { id: OverviewView; label: string }[];

const RANGES: readonly RangeId[] = ["7", "30", "90"];

interface TrafficDay {
	date: string;
	views: number;
	sessions: number;
	signedInViews: number;
	guestViews: number;
}

interface ActivityDay {
	date: string;
	signups: number;
	logs: number;
	reviews: number;
	activePatrons: number;
}

interface CountRow {
	key: string;
	count: number;
}

interface StaffAnalytics {
	traffic: {
		days: TrafficDay[];
		topPages: CountRow[];
		referrers: CountRow[];
		devices: CountRow[];
	};
	activity: {
		days: ActivityDay[];
		totals: { users: number; logs: number; reviews: number; lists: number };
	};
}

const NUMBER_FORMAT = new Intl.NumberFormat("en-US");
const DAY_FORMAT = new Intl.DateTimeFormat("en-US", {
	weekday: "short",
	month: "short",
	day: "numeric",
	timeZone: "UTC",
});

const DAY_COLUMNS: StaffTableColumn[] = [
	{ label: "Day" },
	{ label: "Page views", align: "right" },
	{ label: "Sessions", align: "right" },
	{ label: "Sign-ups", align: "right" },
	{ label: "Logs", align: "right" },
	{ label: "Reviews", align: "right" },
];
const DAY_TEMPLATE = "minmax(0,1.4fr) repeat(5, minmax(0,1fr))";

const SHARE_TEMPLATE = "minmax(0,3fr) minmax(0,1fr) minmax(0,1fr)";

/**
 * Eden turns date-like JSON strings into `Date` at runtime even though the
 * types say `string`; bring every day key back to `YYYY-MM-DD`.
 */
function toDateKey(value: unknown): string {
	if (value instanceof Date) return value.toISOString().slice(0, 10);
	return String(value).slice(0, 10);
}

function normalizeAnalytics(raw: StaffAnalytics): StaffAnalytics {
	return {
		traffic: {
			...raw.traffic,
			days: raw.traffic.days.map((d) => ({ ...d, date: toDateKey(d.date) })),
		},
		activity: {
			...raw.activity,
			days: raw.activity.days.map((d) => ({ ...d, date: toDateKey(d.date) })),
		},
	};
}

function share(part: number, whole: number): string {
	if (whole <= 0) return "—";
	return `${Math.round((part / whole) * 100)}%`;
}

function capitalize(value: string): string {
	return value.charAt(0).toUpperCase() + value.slice(1);
}

interface DayRow {
	date: string;
	views: number;
	sessions: number;
	signups: number;
	logs: number;
	reviews: number;
}

/** Newest first; one row per UTC day joining traffic and Postgres activity. */
function buildDayRows(data: StaffAnalytics): DayRow[] {
	const activityByDate = new Map(data.activity.days.map((d) => [d.date, d]));
	return data.traffic.days
		.map((d) => {
			const activity = activityByDate.get(d.date);
			return {
				date: d.date,
				views: d.views,
				sessions: d.sessions,
				signups: activity?.signups ?? 0,
				logs: activity?.logs ?? 0,
				reviews: activity?.reviews ?? 0,
			};
		})
		.reverse();
}

function RangePicker({
	value,
	onChange,
}: {
	value: RangeId;
	onChange: (next: RangeId) => void;
}) {
	return (
		<div
			role="radiogroup"
			aria-label="Date range"
			className="flex items-center justify-end gap-3 px-3.5 pb-6 text-sm"
		>
			{RANGES.map((range) => (
				<button
					key={range}
					type="button"
					role="radio"
					aria-checked={range === value}
					onClick={() => onChange(range)}
					className={cn(
						"rounded-md tabular-nums transition-colors duration-200",
						range === value
							? "text-foreground"
							: "text-muted-foreground [@media(hover:hover)]:hover:text-foreground/80",
					)}
				>
					{range} days
				</button>
			))}
		</div>
	);
}

function ShareTable({
	label,
	valueLabel,
	rows,
	total,
	emptyText,
}: {
	label: string;
	valueLabel: string;
	rows: readonly CountRow[];
	total: number;
	emptyText: string;
}) {
	const columns: StaffTableColumn[] = [
		{ label },
		{ label: valueLabel, align: "right" },
		{ label: "Share", align: "right" },
	];
	return (
		<StaffTable template={SHARE_TEMPLATE} columns={columns}>
			{rows.length === 0 ? <StaffTableNote>{emptyText}</StaffTableNote> : null}
			{rows.map((row) => (
				<StaffTableRow
					key={row.key}
					columns={columns}
					cells={[
						row.key,
						NUMBER_FORMAT.format(row.count),
						share(row.count, total),
					]}
				/>
			))}
		</StaffTable>
	);
}

/**
 * Staff Overview: word filters pick the table (days · pages · sources ·
 * audience), a quiet range switch sits above it. Traffic is the cookieless
 * aggregate counter; sign-ups, logs and reviews come from Postgres.
 */
export function StaffAnalyticsDashboard() {
	const [view, setView] = useState<OverviewView>("days");
	const [range, setRange] = useState<RangeId>("30");
	const [data, setData] = useState<StaffAnalytics | null>(null);
	const [error, setError] = useState<string | null>(null);
	const requestRef = useRef(0);

	const load = useCallback(async (days: RangeId) => {
		const token = ++requestRef.current;
		try {
			const res = await api.api.staff.analytics.get({ query: { days } });
			if (requestRef.current !== token) return;
			if (res.error) {
				setError(errorMessage(res.error.value, "Couldn't load analytics"));
				return;
			}
			setError(null);
			setData(normalizeAnalytics(res.data as StaffAnalytics));
		} catch {
			if (requestRef.current === token) setError("Couldn't load analytics");
		}
	}, []);

	useEffect(() => {
		void load(range);
	}, [range, load]);

	const views = data
		? data.traffic.days.reduce((sum, d) => sum + d.views, 0)
		: 0;
	const signedInViews = data
		? data.traffic.days.reduce((sum, d) => sum + d.signedInViews, 0)
		: 0;

	let table: ReactNode;
	if (error) {
		table = <StaffTableNote>{error}</StaffTableNote>;
	} else if (!data) {
		table = <StaffTableNote>Loading…</StaffTableNote>;
	} else if (view === "days") {
		table = (
			<StaffTable template={DAY_TEMPLATE} columns={DAY_COLUMNS}>
				{buildDayRows(data).map((row) => (
					<StaffTableRow
						key={row.date}
						columns={DAY_COLUMNS}
						cells={[
							DAY_FORMAT.format(new Date(`${row.date}T00:00:00Z`)),
							NUMBER_FORMAT.format(row.views),
							NUMBER_FORMAT.format(row.sessions),
							NUMBER_FORMAT.format(row.signups),
							NUMBER_FORMAT.format(row.logs),
							NUMBER_FORMAT.format(row.reviews),
						]}
					/>
				))}
			</StaffTable>
		);
	} else if (view === "pages") {
		table = (
			<ShareTable
				label="Page"
				valueLabel="Views"
				rows={data.traffic.topPages}
				total={views}
				emptyText="No page views in this range yet."
			/>
		);
	} else if (view === "sources") {
		table = (
			<ShareTable
				label="Referrer"
				valueLabel="Visits"
				rows={data.traffic.referrers}
				total={data.traffic.referrers.reduce((sum, r) => sum + r.count, 0)}
				emptyText="No outside referrers in this range yet."
			/>
		);
	} else {
		table = (
			<ShareTable
				label="Audience"
				valueLabel="Views"
				rows={[
					{ key: "Signed in", count: signedInViews },
					{ key: "Guests", count: views - signedInViews },
					...data.traffic.devices.map((d) => ({
						key: capitalize(d.key),
						count: d.count,
					})),
				]}
				total={views}
				emptyText="No page views in this range yet."
			/>
		);
	}

	return (
		<>
			<div className={STAFF_FILTER_BAND_CLASSNAME}>
				<StaffTextFilter
					aria-label="Overview"
					value={view}
					options={VIEW_OPTIONS}
					onChange={setView}
				/>
			</div>
			<RangePicker value={range} onChange={setRange} />
			{table}
		</>
	);
}
