/**
 * Left-to-right order of the suggestion cards on `/home`. The for-you queue
 * stays in rank order; this is only where each card sits, so a refresh or a
 * removal never shuffles cards the patron is looking at.
 */

/** Cards in the row. Matches the titles the server sends with logo and trailer. */
export const HERO_CARD_LIMIT = 12;

/** Cards placed left of today's pick so it has a neighbour on both sides. */
const LEAD_CARDS = 2;
const MIN_CARDS_FOR_LEAD = 5;

/** Ranked ids shown in the row. The current title is always one of them. */
export function heroCardIds(
	rankedIds: readonly number[],
	activeId: number | null,
	limit: number = HERO_CARD_LIMIT,
): number[] {
	const shown = rankedIds.slice(0, limit);
	if (
		activeId == null ||
		shown.includes(activeId) ||
		!rankedIds.includes(activeId)
	) {
		return shown;
	}
	return [...shown.slice(0, limit - 1), activeId];
}

/** Pick in the middle, best matches to its right, the last two to its left. */
export function initialHeroCardOrder(
	ids: readonly number[],
	activeId: number | null,
): number[] {
	const start = activeId ?? ids[0];
	if (start == null) return [];
	const rest = ids.filter((id) => id !== start);
	const lead = ids.length >= MIN_CARDS_FOR_LEAD ? LEAD_CARDS : 0;
	const split = rest.length - lead;
	return [...rest.slice(split), start, ...rest.slice(0, split)];
}

export function nextHeroCardOrder(args: {
	previous: readonly number[];
	ids: readonly number[];
	activeId: number | null;
	previousActiveId: number | null;
	/** Once the patron has scrolled, the row keeps its places. */
	patronMoved: boolean;
}): number[] {
	const { previous, ids, activeId, previousActiveId, patronMoved } = args;
	const kept = previous.filter((id) => ids.includes(id));
	if (kept.length === 0) return initialHeroCardOrder(ids, activeId);

	const activeLeft =
		previousActiveId != null && !ids.includes(previousActiveId);
	if (!activeLeft && activeId !== previousActiveId && !patronMoved) {
		return initialHeroCardOrder(ids, activeId);
	}

	const added = ids.filter((id) => !previous.includes(id));
	if (!activeLeft || activeId == null) return [...kept, ...added];

	// The next title takes the place the finished one had.
	const place = previous
		.slice(0, previous.indexOf(previousActiveId))
		.filter((id) => ids.includes(id) && id !== activeId).length;
	const others = [...kept, ...added].filter((id) => id !== activeId);
	return [...others.slice(0, place), activeId, ...others.slice(place)];
}

/** Card to land on when `removedId` leaves: the one on its right, else left. */
export function neighbourAfterRemoval(
	order: readonly number[],
	removedId: number,
): number | null {
	const index = order.indexOf(removedId);
	if (index < 0) return null;
	return order[index + 1] ?? order[index - 1] ?? null;
}
