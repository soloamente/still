"use client";

import { cn } from "@still/ui/lib/utils";
import type { ReactNode } from "react";

import { HOME_COMMUNITY_LOBBY_BODY_CLASSNAME } from "@/lib/home-community-lobby-layout";

/**
 * Community lobby body — document flow inside the catalogue card (page/Lenis scroll),
 * not a nested overflow scrollport (that fought Lenis once `data-lenis-prevent-wheel` was added).
 */
export function HomeCommunityLobbyScroll({
	children,
	className,
	contentKey: _contentKey = "",
}: {
	children: ReactNode;
	className?: string;
	/** Kept for call-site stability when tabs change — no nested scroll to remeasure. */
	contentKey?: string;
}) {
	return (
		<div className={cn(HOME_COMMUNITY_LOBBY_BODY_CLASSNAME, className)}>
			{children}
		</div>
	);
}
