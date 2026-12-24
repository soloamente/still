"use client";

import { type CSSProperties, useEffect, useRef } from "react";

import type { EpisodeNight } from "@/lib/episode-night";
import { useSearchDialogPeoplePortraitScrimColor } from "@/lib/use-search-dialog-people-portrait-scrim-color";

/** Corner of the 1.5rem poster frame, plus the 3px the edge sits outside it. */
const EDGE_RADIUS = 27;

const EDGE_RECT = {
	x: 1,
	y: 1,
	rx: EDGE_RADIUS,
	pathLength: 100,
	style: { width: "calc(100% - 2px)", height: "calc(100% - 2px)" },
} as const;

/**
 * The edge around a poster that shows how close the next episode is: it fills
 * while you wait, a light travels along it on the day, and it stays lit until
 * the episode is watched. Place it inside a `relative` box around the poster.
 */
export function EpisodeEdge({
	night,
	posterUrl,
}: {
	night: EpisodeNight;
	posterUrl: string | null;
}) {
	const svgRef = useRef<SVGSVGElement>(null);
	const sampled = useSearchDialogPeoplePortraitScrimColor(posterUrl);
	const isToday = night.state === "today";

	// The travelling light repaints every frame, so it rests while out of view.
	useEffect(() => {
		const svg = svgRef.current;
		if (!svg || !isToday) return;
		const observer = new IntersectionObserver((entries) => {
			svg.toggleAttribute("data-paused", !entries.at(-1)?.isIntersecting);
		});
		observer.observe(svg);
		return () => observer.disconnect();
	}, [isToday]);

	if (night.state === "catching-up") return null;
	if (night.state === "waiting" && night.fill === null) return null;

	const filled = night.state === "waiting" ? (night.fill ?? 0) * 100 : 100;
	return (
		<svg
			ref={svgRef}
			aria-hidden="true"
			className="episode-edge"
			data-sampled={sampled ? "" : undefined}
			style={
				sampled
					? ({ "--episode-edge-sample": sampled } as CSSProperties)
					: undefined
			}
		>
			<rect {...EDGE_RECT} className="episode-edge-track" />
			{filled > 0 ? (
				<rect
					{...EDGE_RECT}
					className="episode-edge-fill"
					strokeDasharray={filled < 100 ? `${filled} 100` : undefined}
				/>
			) : null}
			{isToday ? (
				<>
					<rect {...EDGE_RECT} className="episode-edge-glow" />
					<rect {...EDGE_RECT} className="episode-edge-light" />
				</>
			) : null}
		</svg>
	);
}
