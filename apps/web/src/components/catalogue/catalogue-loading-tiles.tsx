"use client";

import { cn } from "@still/ui/lib/utils";
import { useEffect, useRef, useState } from "react";

import {
	gridColumnCount,
	loadingTileCount,
} from "@/lib/catalogue-loading-tiles";

/**
 * Loading posters at the end of a catalogue grid. Render inside the grid, after
 * the real tiles: they sit exactly where the next ones will land.
 */
export function CatalogueLoadingTiles({
	itemCount,
	frameClassName,
}: {
	itemCount: number;
	frameClassName?: string;
}) {
	const markerRef = useRef<HTMLSpanElement>(null);
	const [columns, setColumns] = useState(0);

	useEffect(() => {
		const grid = markerRef.current?.parentElement;
		if (!grid) return;
		const measure = () =>
			setColumns(gridColumnCount(getComputedStyle(grid).gridTemplateColumns));
		const observer = new ResizeObserver(measure);
		observer.observe(grid);
		measure();
		return () => observer.disconnect();
	}, []);

	// Keyed by grid position, so tiles stay put as posters take their place.
	const keys = Array.from(
		{ length: loadingTileCount(itemCount, columns) },
		(_, slot) => `loading-${itemCount + slot}`,
	);
	return (
		<>
			<span ref={markerRef} className="hidden" aria-hidden />
			{keys.map((key) => (
				<div
					key={key}
					aria-hidden
					data-catalogue-loading-tile
					className={cn(
						"relative aspect-2/3 w-full overflow-hidden",
						frameClassName,
					)}
				>
					<div className="poster-shimmer" />
				</div>
			))}
		</>
	);
}
