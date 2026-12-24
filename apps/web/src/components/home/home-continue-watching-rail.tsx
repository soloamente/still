"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ContinueWatchingTile } from "@/components/home/continue-watching-tile";
import { PictureRail } from "@/components/home/picture-rail";
import { sortByEpisodeNight } from "@/lib/episode-night";
import type { TvWatchBundle } from "@/lib/tv-watch-types";
import { useLocalDay } from "@/lib/use-local-day";

/**
 * Shows the patron is part-way through, each as a picture of the next episode.
 * On `/home` and `/saved` the row sits straight on the page (`bleed`) and runs
 * off both sides of the screen.
 */
export function HomeContinueWatchingRail({
	items,
	heading = "Continue watching",
	episodeCaption: _episodeCaption = "full",
	titleLines: _titleLines = 1,
	bleed = false,
}: {
	items: TvWatchBundle[];
	/** Section label — watchlist uses “Or continue watching”. */
	heading?: string;
	/** Reserved — episode copy lives under the poster. */
	episodeCaption?: "full" | "code";
	titleLines?: 1 | 2;
	/** Straight on the page: take back the page gutter so tiles leave at the screen edge. */
	bleed?: boolean;
}) {
	const router = useRouter();
	const today = useLocalDay();

	// Sorted from the loaded rows only, so a tile never moves under the finger
	// that just marked it watched.
	const ordered = useMemo(
		() => sortByEpisodeNight(items, today),
		[items, today],
	);
	// Changes belong to the rows they were made on: newly loaded rows replace them.
	const [changes, setChanges] = useState<{
		items: TvWatchBundle[];
		byId: Record<string, TvWatchBundle>;
	}>({ items, byId: {} });
	const changed = changes.items === items ? changes.byId : {};
	const hasChanges = useRef(false);

	const handleChange = useCallback(
		(bundle: TvWatchBundle) => {
			const id = bundle.watch?.id;
			if (!id) return;
			hasChanges.current = true;
			setChanges((prev) => ({
				items,
				byId: { ...(prev.items === items ? prev.byId : {}), [id]: bundle },
			}));
		},
		[items],
	);

	// Visited pages stay cached for two minutes (`staleTimes`), so after a change,
	// leaving or switching filters and back would show the rows from before.
	useEffect(() => {
		void items;
		return () => {
			if (!hasChanges.current) return;
			hasChanges.current = false;
			router.refresh();
		};
	}, [router, items]);

	const railContentKey = useMemo(
		() =>
			ordered
				.map((b) => `${b.watch?.id ?? ""}:${b.show?.tmdbId ?? ""}`)
				.join("\0"),
		[ordered],
	);
	if (ordered.length === 0) return null;

	return (
		<PictureRail
			heading={heading}
			noun="shows"
			contentKey={railContentKey}
			bleed={bleed}
		>
			{ordered.map((item, index) => {
				const bundle = changed[item.watch?.id ?? ""] ?? item;
				const show = bundle.show ?? item.show;
				if (!show) return null;
				return (
					<ContinueWatchingTile
						key={item.watch?.id ?? show.tmdbId}
						bundle={bundle}
						show={show}
						today={today}
						priority={index < 4}
						onChange={handleChange}
					/>
				);
			})}
		</PictureRail>
	);
}
