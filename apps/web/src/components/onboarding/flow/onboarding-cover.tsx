"use client";

import { cn } from "@still/ui/lib/utils";
import { useState } from "react";

import type { OnboardingTitle } from "@/lib/onboarding-title";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

/** A title's artwork. Shows the name in its place if the picture won't load. */
export function OnboardingCover({
	title,
	className,
	isEager = false,
}: {
	title: OnboardingTitle;
	className?: string;
	isEager?: boolean;
}) {
	const [hasFailed, setHasFailed] = useState(false);
	return (
		<span
			className={cn(
				"relative block aspect-2/3 overflow-hidden bg-card",
				className,
			)}
		>
			{hasFailed ? (
				<span className="absolute inset-0 flex items-center justify-center p-2 text-center text-muted-foreground text-xs">
					{title.title}
				</span>
			) : (
				// biome-ignore lint/performance/noImgElement: sized CDN art that moves; the optimizer would refetch it mid-flight.
				<img
					alt=""
					className="size-full select-none object-cover"
					crossOrigin={tmdbCrossOrigin(title.posterUrl)}
					decoding="async"
					draggable={false}
					loading={isEager ? "eager" : "lazy"}
					onError={() => setHasFailed(true)}
					src={tmdbCorsSrc(title.posterUrl)}
				/>
			)}
		</span>
	);
}
