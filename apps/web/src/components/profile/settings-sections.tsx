"use client";

import { usePathname } from "next/navigation";
import { type ComponentType, lazy, Suspense, useEffect } from "react";

import { MeAccountRouteTransition } from "@/components/profile/me-account-route-transition";
import { SettingsIndexList } from "@/components/profile/settings-index-list";
import { useSettingsSurface } from "@/components/profile/settings-surface-context";
import {
	isMeAccountSettingsIndex,
	ME_ACCOUNT_SETTINGS_HOME_HREF,
	type MeAccountNavHref,
	resolveMeAccountNavPath,
} from "@/lib/me-account-nav";

const LOADERS = {
	"/me/settings/profile": () =>
		import("@/components/profile/settings-profile-section").then((m) => ({
			default: m.SettingsProfileSection,
		})),
	"/me/settings/privacy": () =>
		import("@/components/profile/settings-privacy-section").then((m) => ({
			default: m.SettingsPrivacySection,
		})),
	"/me/settings/connections": () =>
		import("@/components/profile/settings-connections-section").then((m) => ({
			default: m.SettingsConnectionsSection,
		})),
	"/me/settings/appearance": () =>
		import("@/components/profile/settings-appearance-section").then((m) => ({
			default: m.SettingsAppearanceSection,
		})),
	"/me/settings/catalogue": () =>
		import("@/components/profile/settings-catalogue-section").then((m) => ({
			default: m.SettingsCatalogueSection,
		})),
	"/me/settings/notifications": () =>
		import("@/components/profile/settings-notifications-section").then((m) => ({
			default: m.SettingsNotificationsSection,
		})),
	"/me/settings/security": () =>
		import("@/components/profile/settings-security-section").then((m) => ({
			default: m.SettingsSecuritySection,
		})),
	"/me/settings/subscription": () =>
		import("@/components/profile/me-subscription-settings").then((m) => ({
			default: m.MeSubscriptionSettings,
		})),
	"/me/settings/data": () =>
		import("@/components/profile/settings-data-section").then((m) => ({
			default: m.SettingsDataSection,
		})),
} satisfies Record<MeAccountNavHref, () => Promise<{ default: ComponentType }>>;

const SECTIONS: Record<string, ComponentType> = Object.fromEntries(
	Object.entries(LOADERS).map(([href, load]) => [href, lazy(load)]),
);

function renderSection(path: string) {
	if (path === ME_ACCOUNT_SETTINGS_HOME_HREF) return <SettingsIndexList />;
	const Section = SECTIONS[path];
	return Section ? (
		<Suspense fallback={null}>
			<Section />
		</Suspense>
	) : null;
}

/** The section the address names. Phones start on the list, desktop on Profile. */
export function SettingsSections() {
	const pathname = usePathname() ?? "";
	const { isDialog } = useSettingsSurface();
	const path =
		!isDialog && isMeAccountSettingsIndex(pathname)
			? ME_ACCOUNT_SETTINGS_HOME_HREF
			: resolveMeAccountNavPath(pathname);

	// Fetch the rest once the open section is in, so switching never waits.
	useEffect(() => {
		const timeoutId = window.setTimeout(() => {
			for (const load of Object.values(LOADERS)) {
				load().catch((error: unknown) => {
					// `lazy` asks again when the section opens.
					console.warn("[settings] section preload failed", error);
				});
			}
		}, 300);
		return () => window.clearTimeout(timeoutId);
	}, []);

	return <MeAccountRouteTransition path={path} renderSection={renderSection} />;
}
