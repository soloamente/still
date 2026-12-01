import type { StatStripItem } from "@still/ui/components/stat-strip";

const MIN_FIGURES = 2;

function compact(n: number): string {
	return n >= 1000
		? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`
		: String(n);
}

/** `senseAverage` is the detail payload's `community.averageRating`, already 0–10 display. */
export function buildGameStats(input: {
	mainAndExtras: number | null | undefined;
	criticScore: number | null | undefined;
	senseAverage: number | null | undefined;
	senseRatings: number;
}): StatStripItem[] {
	const items: StatStripItem[] = [];
	if (input.mainAndExtras != null && input.mainAndExtras > 0) {
		items.push({
			key: "beat",
			value: `${Math.round(input.mainAndExtras)}h`,
			caption: "Main + extras",
		});
	}
	if (input.criticScore != null) {
		items.push({
			key: "critics",
			value: String(Math.round(input.criticScore)),
			caption: "Critics",
		});
	}
	if (input.senseAverage != null) {
		const value =
			input.senseAverage >= 10 ? "10" : input.senseAverage.toFixed(1);
		items.push({ key: "score", value, caption: "Sense score", accent: true });
	}
	if (input.senseRatings > 0) {
		items.push({
			key: "ratings",
			value: compact(input.senseRatings),
			caption: "Sense ratings",
		});
	}
	return items.length >= MIN_FIGURES ? items : [];
}
