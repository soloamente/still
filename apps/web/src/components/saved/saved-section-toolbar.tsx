"use client";

import { useRouter, useSearchParams } from "next/navigation";

import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { parseSavedSection, type SavedSection } from "@/lib/saved-page";

const SECTION_OPTIONS: readonly { id: SavedSection; label: string }[] = [
	{ id: "watchlist", label: "Watchlist" },
	{ id: "wishlist", label: "Wishlist" },
	{ id: "quotes", label: "Quotes" },
];

function buildSavedHref(
	section: SavedSection,
	params: URLSearchParams,
): string {
	const next = new URLSearchParams(params.toString());
	next.set("section", section);
	if (section !== "quotes") {
		next.delete("view");
		next.delete("status");
		next.delete("kind");
	}
	if (section !== "watchlist") {
		next.delete("order");
		next.delete("providers");
		next.delete("filters");
		next.delete("watchMedia");
	}
	return `/saved?${next.toString()}`;
}

/** Left pills on `/saved` — Watchlist · Wishlist · Quotes. */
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
				router.push(buildSavedHref(next as SavedSection, searchParams), {
					scroll: false,
				});
			}}
			options={SECTION_OPTIONS}
			compact
		/>
	);
}
