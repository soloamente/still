import { monthLabel, periodLabel } from "@/lib/roadmap";

export type Option = { value: string; label: string };

const YEARS_AHEAD = 3;
const RELEASE_MONTHS_BACK = 24;

function withCurrent(
	options: Option[],
	current: string | null,
	label: (value: string) => string,
): Option[] {
	if (!current || options.some((option) => option.value === current)) {
		return options;
	}
	return [{ value: current, label: label(current) }, ...options];
}

/** Rough periods from this year on, plus whatever the feature already has. */
export function periodOptions(now: Date, current: string | null): Option[] {
	const first = now.getUTCFullYear();
	const options = Array.from({ length: YEARS_AHEAD + 1 }, (_, index) => {
		const year = String(first + index);
		return [`${year}-early`, `${year}-mid`, `${year}-late`, year];
	})
		.flat()
		.map((value) => ({
			value,
			label: value.includes("-") ? periodLabel(value) : `Some time in ${value}`,
		}));
	return withCurrent(options, current, periodLabel);
}

function releaseLabel(value: string): string {
	const [year, month] = value.split("-");
	return `${monthLabel(Number(month) - 1)} ${year}`;
}

/** Recent months, newest first. */
export function releaseMonthOptions(
	now: Date,
	current: string | null,
): Option[] {
	const latest = now.getUTCFullYear() * 12 + now.getUTCMonth();
	const options = Array.from({ length: RELEASE_MONTHS_BACK }, (_, index) => {
		const month = latest - index;
		const value = `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, "0")}`;
		return { value, label: releaseLabel(value) };
	});
	return withCurrent(options, current, releaseLabel);
}
