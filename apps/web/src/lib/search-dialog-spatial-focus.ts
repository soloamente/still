import type { SearchDialogResultArrow } from "@/lib/search-dialog-result-keyboard";

export type SpatialItem = {
	index: number;
	left: number;
	top: number;
	right: number;
	bottom: number;
};

/** Slack for rounding and for tiles that share a row without lining up exactly. */
const TOLERANCE_PX = 8;

function gapBetween(
	aStart: number,
	aEnd: number,
	bStart: number,
	bEnd: number,
): number {
	return Math.max(0, bStart - aEnd, aStart - bEnd);
}

/**
 * Moves arrow-key focus by where things are on screen, for layouts that mix
 * rails, cards and tiles of different sizes. Stays put when nothing lies that way.
 */
export function moveSpatialFocus(
	focusedIndex: number | null,
	items: readonly SpatialItem[],
	direction: SearchDialogResultArrow,
): number {
	const current = items.find((item) => item.index === focusedIndex);
	if (!current) {
		const indexes = items.map((item) => item.index);
		if (indexes.length === 0) return 0;
		return direction === "up" ? Math.max(...indexes) : Math.min(...indexes);
	}

	const isSideways = direction === "left" || direction === "right";
	const candidates = items.flatMap((item) => {
		const distance = {
			left: current.left - item.right,
			right: item.left - current.right,
			up: current.top - item.bottom,
			down: item.top - current.bottom,
		}[direction];
		const drift = isSideways
			? gapBetween(current.top, current.bottom, item.top, item.bottom)
			: gapBetween(current.left, current.right, item.left, item.right);
		// Sideways stays on the row; up and down may land on a shorter row.
		if (item === current || distance < -TOLERANCE_PX) return [];
		if (isSideways && drift > 0) return [];
		return [{ index: item.index, distance, drift }];
	});
	if (candidates.length === 0) return current.index;

	const nearest = Math.min(...candidates.map(({ distance }) => distance));
	const [best] = candidates
		.filter(({ distance }) => distance <= nearest + TOLERANCE_PX)
		.toSorted((a, b) => a.drift - b.drift || a.index - b.index);
	return best?.index ?? current.index;
}

/** Every arrow-key stop inside `root`, measured where it is drawn now. */
export function readSpatialItems(root: ParentNode): SpatialItem[] {
	return [
		...root.querySelectorAll<HTMLElement>("[data-search-dialog-result-index]"),
	].map((element) => {
		const { left, top, right, bottom } = element.getBoundingClientRect();
		return {
			index: Number(element.dataset.searchDialogResultIndex),
			left,
			top,
			right,
			bottom,
		};
	});
}
