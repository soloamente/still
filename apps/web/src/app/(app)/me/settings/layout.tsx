import { headers } from "next/headers";
import { type ReactNode, Suspense } from "react";

import HomeLoading from "@/app/(app)/home/loading";
import HomePage from "@/app/(app)/home/page";
import { SettingsHomeBehind } from "@/components/profile/settings-home-behind";
import { SettingsLoader } from "@/components/profile/settings-loader";
import { SettingsLoading } from "@/components/profile/settings-loading";
import { SettingsSurface } from "@/components/profile/settings-surface";
import { authServer } from "@/lib/auth-server";
import { fetchMeProfile, PROFILE_FETCH_FAILED } from "@/lib/fetch-me-profile";
import { buildPatronNavUserOrNull } from "@/lib/patron-nav-user";

/**
 * A settings address loaded directly: a refresh, an email link, or coming back
 * from Discord, Steam or billing. From inside the app, `@settings` opens over
 * the current page instead.
 */
export default async function SettingsLayout({
	children,
}: {
	children: ReactNode;
}) {
	return (
		<>
			<SettingsSurface pageBehind={<HomeBehind />}>
				<Suspense fallback={<SettingsLoading />}>
					<SettingsLoader />
				</Suspense>
			</SettingsSurface>
			{children}
		</>
	);
}

/** Phones never see it, so they don't wait for it either. */
async function HomeBehind() {
	const userAgent = (await headers()).get("user-agent") ?? "";
	if (/Mobi/i.test(userAgent)) return null;

	const [session, me] = await Promise.all([authServer(), fetchMeProfile()]);
	const profile = me === PROFILE_FETCH_FAILED ? null : me;
	return (
		<SettingsHomeBehind user={buildPatronNavUserOrNull(session, profile)}>
			<Suspense fallback={<HomeLoading />}>
				<HomePage searchParams={Promise.resolve({})} />
			</Suspense>
		</SettingsHomeBehind>
	);
}
