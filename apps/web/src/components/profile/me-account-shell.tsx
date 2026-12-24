"use client";

import { cn } from "@still/ui/lib/utils";
import type { ReactNode } from "react";

import { appShellMainContentMinHeightStyle } from "@/components/app/app-shell";
import { MeAccountTopBar } from "@/components/profile/me-account-top-bar";
import { PROFILE_LOBBY_BODY_GUTTER_CLASSNAME } from "@/components/profile/profile-patron-header";
import { HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME } from "@/lib/home-lobby-catalogue-layout";

/** Settings on phones: a page of its own, one section at a time. */
export function MeAccountShell({
	children,
	onBack,
	onLeave,
}: {
	children: ReactNode;
	/** From a section to the list. */
	onBack: () => void;
	/** Out of Settings. */
	onLeave: () => void;
}) {
	return (
		// Match `#main-content` min height so the raised `bg-card` fills the
		// viewport under the top bar, not only as tall as the fields.
		<div
			className="flex min-h-0 flex-1 flex-col bg-background"
			style={appShellMainContentMinHeightStyle}
		>
			<MeAccountTopBar onBack={onBack} onLeave={onLeave} />
			<section
				className={cn(
					HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
					"min-h-0 flex-1 gap-0 p-0",
				)}
			>
				<div
					className={cn(
						"flex min-h-0 w-full min-w-0 flex-1 flex-col pt-7 pb-10",
						PROFILE_LOBBY_BODY_GUTTER_CLASSNAME,
					)}
				>
					{children}
				</div>
			</section>
		</div>
	);
}
