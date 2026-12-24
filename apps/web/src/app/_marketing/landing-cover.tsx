import { cn } from "@still/ui/lib/utils";
import Image from "next/image";

import { tmdbPosterUrlFromPath } from "@/lib/tmdb-poster-url";

import type { LandingShelfItem } from "./landing-content";

/** Where a title's own poster or cover lives. */
export function landingCoverUrl(item: LandingShelfItem): string {
	return item.kind === "game"
		? item.cover
		: (tmdbPosterUrlFromPath(item.posterPath, "w500") ?? "");
}

/** A poster or game cover. The parent sets the width. */
export function LandingCover({
	item,
	sizes,
	className,
	isDecorative = false,
}: {
	item: LandingShelfItem;
	sizes: string;
	className?: string;
	/** The title is already written next to it. */
	isDecorative?: boolean;
}) {
	return (
		<div
			className={cn(
				"relative aspect-2/3 overflow-hidden rounded-lg bg-card sm:rounded-xl",
				className,
			)}
		>
			<Image
				src={landingCoverUrl(item)}
				alt={isDecorative ? "" : item.title}
				fill
				sizes={sizes}
				className="object-cover"
			/>
		</div>
	);
}
