/** Shortest bar, as a share of the column, so a 1-log patron still reads as a bar. */
const MIN_BAR_RATIO = 0.16;
/** Opacity of the outermost columns — the podium fades toward the card edges. */
const EDGE_OPACITY = 0.4;

export type RankTone = "gold" | "silver" | "bronze" | "neutral";

/**
 * Center-out podium order: 1st in the middle, 2nd to its left, 3rd to its
 * right, then 4th left, 5th right… (Figma "Community Highlights" card).
 * Always an odd number of columns so 1st sits dead center: an even board
 * gets an empty `null` slot on the right to balance the extra left column.
 */
export function arrangeCenterOut<T extends { rank: number }>(
	entries: readonly T[],
): (T | null)[] {
	const ordered = [...entries].sort((a, b) => a.rank - b.rank);
	if (!ordered.length) return [];
	const left: T[] = [];
	const right: (T | null)[] = [];
	ordered.slice(1).forEach((entry, index) => {
		if (index % 2 === 0) left.unshift(entry);
		else right.push(entry);
	});
	while (right.length < left.length) right.push(null);
	return [...left, ordered[0] as T, ...right];
}

/** Square-root scale: the leader fills the column, mid counts stay legible next to it. */
export function barHeightRatio(count: number, maxCount: number): number {
	if (maxCount <= 0 || count <= 0) return MIN_BAR_RATIO;
	return Math.max(MIN_BAR_RATIO, Math.min(1, Math.sqrt(count / maxCount)));
}

export function rankTone(rank: number): RankTone {
	if (rank === 1) return "gold";
	if (rank === 2) return "silver";
	if (rank === 3) return "bronze";
	return "neutral";
}

export function rankOrdinal(rank: number): string {
	const mod100 = rank % 100;
	if (mod100 >= 11 && mod100 <= 13) return `${rank}th`;
	switch (rank % 10) {
		case 1:
			return `${rank}st`;
		case 2:
			return `${rank}nd`;
		case 3:
			return `${rank}rd`;
		default:
			return `${rank}th`;
	}
}

/** Columns either side of the center that stay fully visible — only 1st. */
const FULL_OPACITY_REACH = 0;
/** Slots from the center at which a column reaches `EDGE_OPACITY` (9 columns → 4). */
const FADE_REACH = 4;

/**
 * Bar-wash opacity by distance from the center column, in slots: 1st is solid,
 * each slot outward fades a step, bottoming out at `EDGE_OPACITY`.
 * Absolute (not relative to the column count), so a 2-patron card stays solid.
 */
export function columnFade(distanceFromCenter: number): number {
	const beyond = Math.max(0, Math.abs(distanceFromCenter) - FULL_OPACITY_REACH);
	const span = FADE_REACH - FULL_OPACITY_REACH;
	return 1 - Math.min(beyond / span, 1) * (1 - EDGE_OPACITY);
}
