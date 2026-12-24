"use client";

import type { ReactNode } from "react";

import { tmdbCorsSrc } from "@/lib/tmdb-poster-url";
import { useSoftwareGpuRendering } from "@/lib/use-software-gpu-rendering";

/**
 * The screen of the trailer sheet. With the house lights down, a blurred copy of
 * the title's own artwork glows around the player, like light off a cinema
 * screen. The player is a third-party frame we cannot read, so the glow drifts
 * on its own rather than follow the picture. Styles: `signature-effects.css`.
 */
export function TrailerStage({
	artworkUrl,
	children,
}: {
	/** Poster or cover the glow takes its colours from. */
	artworkUrl?: string | null;
	children: ReactNode;
}) {
	const softwareGpu = useSoftwareGpuRendering();
	return (
		<div className="relative">
			{artworkUrl && !softwareGpu ? (
				<div aria-hidden className="trailer-glow">
					<div
						className="trailer-glow__light"
						style={{
							backgroundImage: `url(${JSON.stringify(tmdbCorsSrc(artworkUrl))})`,
						}}
					/>
				</div>
			) : null}
			<div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-absolute-black">
				{children}
			</div>
		</div>
	);
}

/** Wide enough to feel like a screen, never taller than the sheet. */
export const TRAILER_STAGE_COLUMN_CLASSNAME =
	"mx-auto w-full max-w-[min(64rem,calc((88svh-11rem)*16/9))] px-4 pt-2 pb-10";
