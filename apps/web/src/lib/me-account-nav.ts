/** Ordered settings sections — index drives page-slide direction. */
export const ME_ACCOUNT_NAV_ITEMS = [
	{ href: "/me/settings/profile", label: "Profile", group: "You" },
	{ href: "/me/settings/privacy", label: "Privacy", group: "You" },
	{ href: "/me/settings/connections", label: "Connections", group: "You" },
	{ href: "/me/settings/appearance", label: "Appearance", group: "Sense" },
	{ href: "/me/settings/catalogue", label: "Catalogue", group: "Sense" },
	{
		href: "/me/settings/notifications",
		label: "Notifications",
		group: "Sense",
	},
	{ href: "/me/settings/security", label: "Security", group: "Account" },
	{
		href: "/me/settings/subscription",
		label: "Subscription",
		group: "Account",
	},
	{ href: "/me/settings/data", label: "Data", group: "Account" },
] as const;

export type MeAccountNavItem = (typeof ME_ACCOUNT_NAV_ITEMS)[number];
export type MeAccountNavHref = MeAccountNavItem["href"];

/** Section groups, in order, for the sidebar and the phone list. */
export const ME_ACCOUNT_NAV_GROUPS = (["You", "Sense", "Account"] as const).map(
	(label) => ({
		label,
		items: ME_ACCOUNT_NAV_ITEMS.filter((item) => item.group === label),
	}),
);

/** Settings entry: the section list on phones, Profile beside the rail on desktop. */
export const ME_ACCOUNT_SETTINGS_HOME_HREF = "/me/settings";

const FIRST_SECTION_HREF: MeAccountNavHref = ME_ACCOUNT_NAV_ITEMS[0].href;

export function isMeAccountSettingsIndex(pathname: string): boolean {
	return pathname === "/me/settings" || pathname === "/me/settings/";
}

/** Legacy `/me/settings` and unknown subpaths resolve to Profile for the rail. */
export function resolveMeAccountNavPath(pathname: string): string {
	if (isMeAccountSettingsIndex(pathname)) {
		return FIRST_SECTION_HREF;
	}
	// Legacy route — the Imports tab became Data (import + export + danger zone).
	if (
		pathname === "/me/settings/imports" ||
		pathname.startsWith("/me/settings/imports/")
	) {
		return "/me/settings/data";
	}
	const match = ME_ACCOUNT_NAV_ITEMS.find(
		(item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
	);
	if (match) return match.href;
	// Experience folded into Appearance (motion and sound).
	if (pathname.startsWith("/me/settings/experience")) {
		return "/me/settings/appearance";
	}
	if (pathname.startsWith("/me/settings/")) {
		return FIRST_SECTION_HREF;
	}
	return pathname;
}

/** Slide order: the phone list sits before every section. */
export function meAccountNavIndex(pathname: string): number {
	if (isMeAccountSettingsIndex(pathname)) return -1;
	const resolved = resolveMeAccountNavPath(pathname);
	const idx = ME_ACCOUNT_NAV_ITEMS.findIndex((item) => item.href === resolved);
	return idx === -1 ? 0 : idx;
}

export function isMeAccountNavActive(
	pathname: string,
	href: MeAccountNavHref,
): boolean {
	return resolveMeAccountNavPath(pathname) === href;
}
