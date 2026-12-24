"use client";

import type { ReactNode } from "react";

import type { AccountMenuUser } from "@/components/app/app-user-account-menu";
import { NavigationLocationOverride } from "@/components/app/navigation-location-override";
import { LobbyChromeHost } from "@/components/home/lobby-chrome-host";

const NO_QUERY = new URLSearchParams();

/** Home, drawn behind the Settings dialog when Settings is loaded directly. */
export function SettingsHomeBehind({
	user,
	children,
}: {
	user: AccountMenuUser | null;
	children: ReactNode;
}) {
	return (
		<NavigationLocationOverride pathname="/home" searchParams={NO_QUERY}>
			<LobbyChromeHost user={user}>{children}</LobbyChromeHost>
		</NavigationLocationOverride>
	);
}
