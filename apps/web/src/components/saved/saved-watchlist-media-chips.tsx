"use client";

import { useRouter, useSearchParams } from "next/navigation";

import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";

export type SavedWatchlistMedia = "all" | "movie" | "tv";

function parseWatchMedia(raw: string | null): SavedWatchlistMedia {
	if (raw === "movie" || raw === "tv") return raw;
	return "all";
}

const OPTIONS: readonly { id: SavedWatchlistMedia; label: string }[] = [
	{ id: "all", label: "All" },
	{ id: "movie", label: "Movies" },
	{ id: "tv", label: "TV" },
];

/** Movies · TV filter for the watchlist grid on `/saved`. */
export function SavedWatchlistMediaChips() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const value = parseWatchMedia(searchParams.get("watchMedia"));

	return (
		<SegmentedPillToolbar
			layoutId="saved-watchlist-media-pill"
			aria-label="Watchlist media"
			value={value}
			onChange={(next) => {
				const params = new URLSearchParams(searchParams.toString());
				params.set("section", "watchlist");
				if (next === "all") params.delete("watchMedia");
				else params.set("watchMedia", next);
				router.replace(`/saved?${params.toString()}`, { scroll: false });
			}}
			options={OPTIONS}
			compact
			// Same treatment as the Saved section pills: card track, canvas pill.
			className="bg-card"
			indicatorClassName="bg-background"
		/>
	);
}
