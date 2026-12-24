"use client";

import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";

export const ROADMAP_VIEW_IDS = ["plan", "timeline", "wanted"] as const;
export type RoadmapView = (typeof ROADMAP_VIEW_IDS)[number];

const PATH = "/roadmap";

/** Next keeps `useSearchParams` in step with these native history calls. */
function hrefWith(changes: Record<string, string | null>): string {
	const params = new URLSearchParams(window.location.search);
	for (const [key, value] of Object.entries(changes)) {
		if (value === null) params.delete(key);
		else params.set(key, value);
	}
	const query = params.toString();
	return query ? `${PATH}?${query}` : PATH;
}

/**
 * The view and the open feature live in the address, so both can be shared and
 * the Back button closes a feature.
 */
export function useRoadmapAddress() {
	const params = useSearchParams();
	const itemId = params.get("item");
	const addressView =
		ROADMAP_VIEW_IDS.find((id) => id === params.get("view")) ?? "plan";
	// The address catches up a moment after a press; the tab must not wait for it.
	const [view, setView] = useState<RoadmapView>(addressView);
	const [lastAddressView, setLastAddressView] = useState(addressView);
	if (addressView !== lastAddressView) {
		setLastAddressView(addressView);
		setView(addressView);
	}
	// Set while a guest signs in: the address names the feature, but it's closed.
	const [closedId, setClosedId] = useState<string | null>(null);
	const hasPushed = useRef(false);

	return {
		view,
		isSuggesting: params.get("suggest") === "1",
		openId: itemId === closedId ? null : itemId,
		setView: (next: RoadmapView) => {
			setView(next);
			window.history.replaceState(
				null,
				"",
				hrefWith({ view: next === "plan" ? null : next }),
			);
		},
		openItem: (id: string) => {
			setClosedId(null);
			if (id === itemId) return;
			hasPushed.current = true;
			window.history.pushState(null, "", hrefWith({ item: id }));
		},
		closeItem: () => {
			if (hasPushed.current) {
				hasPushed.current = false;
				window.history.back();
				return;
			}
			window.history.replaceState(null, "", hrefWith({ item: null }));
		},
		/** Signing in returns to this feature, open. */
		returnToItem: (id: string) => {
			setClosedId(id);
			window.history.replaceState(null, "", hrefWith({ item: id }));
		},
		/** Signing in returns to the suggestion form. */
		returnToSuggest: () =>
			window.history.replaceState(
				null,
				"",
				hrefWith({ item: null, suggest: "1" }),
			),
	};
}
