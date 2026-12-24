"use client";

import { cn } from "@still/ui/lib/utils";
import type { ReactNode } from "react";

import {
	posterSampledScrimStyle,
	posterTwoLineScrimStyle,
} from "@/lib/search-dialog-people-portrait-scrim";
import { useSearchDialogPeoplePortraitScrimColor } from "@/lib/use-search-dialog-people-portrait-scrim-color";

/**
 * Bottom fade sampled from the poster — same chromatic dark swatch as search
 * actor tiles, instead of a flat black plate.
 */
export function PosterSampledScrim({
	posterUrl,
	children,
	/** Diary / watchlist tiles hide the scrim on hover; list lobby keeps title readable. */
	hideOnHover = true,
	/** Default centered (catalogue); left + bottom for rails with two-line episode labels. */
	contentAlign = "center",
	/** The caption has a second line, which needs a deeper fade. */
	isTwoLine = false,
	className,
}: {
	posterUrl: string | null;
	children: ReactNode;
	hideOnHover?: boolean;
	contentAlign?: "center" | "start";
	isTwoLine?: boolean;
	className?: string;
}) {
	const color = useSearchDialogPeoplePortraitScrimColor(posterUrl);
	return (
		<div
			className={cn(
				// Slight bottom inset — clears the rounded lip without floating the caption.
				"pointer-events-none absolute inset-0 z-10 flex flex-col justify-end",
				contentAlign === "start"
					? "items-start px-4 pb-3.5 text-left sm:px-5 sm:pb-4"
					: "items-center px-7 pb-4 text-center sm:px-8",
				className,
				hideOnHover &&
					"opacity-100 transition-opacity duration-200 ease-out motion-reduce:transition-none [@media(hover:hover)]:group-hover:opacity-0",
			)}
			style={
				isTwoLine
					? posterTwoLineScrimStyle(color)
					: posterSampledScrimStyle(color)
			}
		>
			{children}
		</div>
	);
}
