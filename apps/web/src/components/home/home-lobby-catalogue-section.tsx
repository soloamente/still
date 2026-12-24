"use client";

import { cn } from "@still/ui/lib/utils";
import type { ReactNode } from "react";

import { HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME } from "@/lib/home-lobby-catalogue-layout";

/**
 * Movies/TV/Community lobby card — taste-hero media renders inside `HomeTasteMatchedHero`.
 */
export function HomeLobbyCatalogueSection({
	children,
	className,
}: {
	children: ReactNode;
	/** Movie home passes the 32px radius once the hero is its own card. */
	className?: string;
}) {
	return (
		<section
			className={cn(
				HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
				// Visible so catalogue poster lift/scale is not clipped; hero media
				// self-rounds via `HOME_TASTE_HERO_SHELL_MEDIA_CLASSNAME`.
				"relative overflow-visible",
				className,
			)}
		>
			<div className="relative z-10 flex min-h-0 flex-1 flex-col gap-2.5">
				{children}
			</div>
		</section>
	);
}
