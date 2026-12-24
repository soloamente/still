"use client";

import { useRouter, useSearchParams } from "next/navigation";

import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { parseSavedSection, type SavedSection } from "@/lib/saved-page";

const SECTION_OPTIONS: readonly { id: SavedSection; label: string }[] = [
	{ id: "watchlist", label: "Watchlist" },
	{ id: "wishlist", label: "Wishlist" },
	{ id: "listen-later", label: "Listen later" },
	{ id: "lists", label: "Lists" },
	{ id: "quotes", label: "Quotes" },
];

/**
 * Each section owns its own query keys (`order` means different things on
 * Watchlist and Lists), so switching sections starts from a clean query.
 */
function buildSavedHref(section: SavedSection): string {
	return `/saved?section=${section}`;
}

/** Left pills on `/saved` — Watchlist · Wishlist · Listen later · Lists · Quotes. */
export function SavedSectionToolbar() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const section = parseSavedSection(searchParams.get("section"));

	return (
		<SegmentedPillToolbar
			layoutId="saved-section-pill"
			aria-label="Saved collections"
			value={section}
			onChange={(next) => {
				router.push(buildSavedHref(next as SavedSection), {
					scroll: false,
				});
			}}
			options={SECTION_OPTIONS}
			compact
			// Sits inside a `bg-card` section card: card track, canvas pill.
			className="bg-card"
			indicatorClassName="bg-background"
		/>
	);
}
