"use client";

import { useState } from "react";

import { initialHeroCardOrder, nextHeroCardOrder } from "@/lib/hero-card-order";

/**
 * Card positions for the current queue. Worked out while rendering, so the row
 * never paints one frame in the old order.
 */
export function useHeroCardOrder(args: {
	ids: readonly number[];
	activeId: number | null;
	patronMoved: boolean;
}): number[] {
	const { ids, activeId, patronMoved } = args;
	const idsKey = ids.join(",");
	const [state, setState] = useState(() => ({
		idsKey,
		activeId,
		order: initialHeroCardOrder(ids, activeId),
	}));
	if (state.idsKey === idsKey && state.activeId === activeId) {
		return state.order;
	}
	const next = nextHeroCardOrder({
		previous: state.order,
		ids,
		activeId,
		previousActiveId: state.activeId,
		patronMoved,
	});
	// Same places keep the same array, so layout work only runs on real moves.
	const order = next.join(",") === state.order.join(",") ? state.order : next;
	setState({ idsKey, activeId, order });
	return order;
}
