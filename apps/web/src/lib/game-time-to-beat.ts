export type TimeToBeatRow = {
	id: "main" | "extras" | "complete" | "viewer";
	label: string;
	hours: number;
	/** Share of the longest row, 0–100. */
	percent: number;
};

export type TimeToBeat = {
	mainStory?: number;
	mainAndExtras?: number;
	completionist?: number;
};

export function formatGameHours(hours: number): string {
	return `${hours.toLocaleString("en-US", { maximumFractionDigits: 1 })} h`;
}

/** Bars for the section, with the viewer's own logged hours last. */
export function timeToBeatRows(
	times: TimeToBeat | undefined,
	viewerHours: string | null | undefined,
): TimeToBeatRow[] {
	const typical = [
		{ id: "main" as const, label: "Main story", hours: times?.mainStory },
		{
			id: "extras" as const,
			label: "Main and extras",
			hours: times?.mainAndExtras,
		},
		{
			id: "complete" as const,
			label: "Completionist",
			hours: times?.completionist,
		},
	].filter(
		(row): row is typeof row & { hours: number } =>
			row.hours != null && row.hours > 0,
	);
	if (typical.length === 0) return [];
	const mine = Number(viewerHours ?? Number.NaN);
	const rows = [
		...typical,
		...(mine > 0
			? [{ id: "viewer" as const, label: "Your time", hours: mine }]
			: []),
	];
	const longest = Math.max(...rows.map((row) => row.hours));
	return rows.map((row) => ({
		...row,
		percent: Math.round((row.hours / longest) * 100),
	}));
}
