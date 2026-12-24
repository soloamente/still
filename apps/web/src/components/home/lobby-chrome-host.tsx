"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import type { AccountMenuUser } from "@/components/app/app-user-account-menu";
import { LobbyStickyChromeFallback } from "@/components/app/lobby-suspense-fallbacks";
import { HomeLobbyNavigationRoot } from "@/components/home/home-lobby-navigation-root";
import { HomeStickyChrome } from "@/components/home/home-sticky-chrome";
import { isPersistentLobbyChromePath } from "@/lib/lobby-chrome-paths";

/**
 * Mounted once in the `(app)` layout. On `/home` (Movies · Community) and
 * `/games` it renders the sticky header above the page and the shared lobby
 * navigation context, so moving between those routes keeps the header — and
 * its sliding browse pill — mounted while only the page body swaps. Other
 * routes render their own chrome and pass straight through.
 */
export function LobbyChromeHost({
	user,
	children,
}: {
	user: AccountMenuUser | null;
	children: ReactNode;
}) {
	const pathname = usePathname() ?? "";
	if (!isPersistentLobbyChromePath(pathname)) return children;

	return (
		<HomeLobbyNavigationRoot>
			{/* useSearchParams inside the header needs a boundary in a layout. */}
			<Suspense fallback={<LobbyStickyChromeFallback />}>
				<HomeStickyChrome user={user} />
			</Suspense>
			{children}
		</HomeLobbyNavigationRoot>
	);
}
