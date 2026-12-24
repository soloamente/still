import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { AppPatronAudioScope } from "@/components/app/app-patron-audio-scope";
import { AppShell } from "@/components/app/app-shell";
import { AppThemeShell } from "@/components/app/app-theme-shell";
import { PublicShareShell } from "@/components/app/public-share-shell";
import { TimeZoneSync } from "@/components/app/time-zone-sync";
import { GuestAccountProvider } from "@/components/auth/guest-account-dialog";
import { VerifyEmailBanner } from "@/components/auth/verify-email-banner";
import { SteamDiaryPrompt } from "@/components/games/steam-diary-prompt";
import { LobbyChromeHost } from "@/components/home/lobby-chrome-host";
import { NsfwSettingsProvider } from "@/components/media/nsfw-art";
import { InboxRealtimeSubscriber } from "@/components/notifications/inbox-realtime-subscriber";
import { NotificationsInboxProvider } from "@/components/notifications/notifications-inbox-provider";
import { PatronEntitlementsProviderFromProfile } from "@/components/plans/patron-entitlements-provider";
import { SettingsLayer } from "@/components/profile/settings-layer";
import { PatronOnlineProvider } from "@/components/realtime/patron-online-provider";
import { RealtimeRootProvider } from "@/components/realtime/realtime-root-provider";
import { ImpersonationBanner } from "@/components/staff/impersonation-banner";
import { PatronActivityProvider } from "@/hooks/use-patron-activity-tracker";
import { patronMeetsAdultAgeGate } from "@/lib/adult-content-age-gate";
import { authServer } from "@/lib/auth-server";
import {
	fetchMeProfile,
	type MeProfile,
	PROFILE_FETCH_FAILED,
} from "@/lib/fetch-me-profile";
import { isAccountRequiredPath } from "@/lib/guest-browse-paths";
import { patronNeedsOnboarding } from "@/lib/onboarding-gate";
import {
	buildPatronNavUser,
	buildPatronNavUserOrNull,
} from "@/lib/patron-nav-user";
import {
	readBlurNsfwPostersPref,
	readShowAdultContentPref,
} from "@/lib/profile-preferences";
import { isShareableAppPath } from "@/lib/shareable-app-paths";
import { AppLayoutFallback } from "./app-layout-fallback";

/**
 * Cache Components: the session, pathname header and `/profiles/me` are
 * request data, so the gate streams inside `<Suspense>` while the static
 * fallback shell paints first. Nothing in here is ever `"use cache"`d.
 */
export default function AppLayout({
	children,
	settings,
}: {
	children: ReactNode;
	/** `@settings`: Settings, when it is opened over another page. */
	settings: ReactNode;
}) {
	return (
		<Suspense fallback={<AppLayoutFallback />}>
			<AppLayoutGate settings={settings}>{children}</AppLayoutGate>
		</Suspense>
	);
}

async function AppLayoutGate({
	children,
	settings,
}: {
	children: ReactNode;
	settings: ReactNode;
}) {
	const session = await authServer();
	const pathname =
		(await headers()).get("x-still-pathname")?.split("?")[0] ?? "";
	const isPublicShareRoute = isShareableAppPath(pathname);

	// Film/TV/profile/people/journal — crawler-safe share chrome (not the full guest shell).
	if (!session && isPublicShareRoute) {
		return (
			<PatronEntitlementsProviderFromProfile profile={null}>
				<AppThemeShell initialAppearance={null} isPro={false}>
					<AppPatronAudioScope>
						<GuestAccountProvider>
							<PublicShareShell>
								<LobbyChromeHost user={null}>{children}</LobbyChromeHost>
							</PublicShareShell>
						</GuestAccountProvider>
					</AppPatronAudioScope>
				</AppThemeShell>
			</PatronEntitlementsProviderFromProfile>
		);
	}

	// Personal routes never paint for guests — proxy usually redirects first;
	// keep a layout safety net so diary/etc. never render unsigned.
	if (!session && isAccountRequiredPath(pathname)) {
		redirect("/home?account=1");
	}

	// Browse paths (`/home`, …) — full AppShell with no patron; free-tier entitlements for shared UI (e.g. Community list tiles).
	if (!session) {
		return (
			<PatronEntitlementsProviderFromProfile profile={null}>
				<AppThemeShell initialAppearance={null} isPro={false}>
					<AppPatronAudioScope>
						<GuestAccountProvider>
							<AppShell user={null}>
								<LobbyChromeHost user={null}>{children}</LobbyChromeHost>
							</AppShell>
						</GuestAccountProvider>
					</AppPatronAudioScope>
				</AppThemeShell>
			</PatronEntitlementsProviderFromProfile>
		);
	}

	const profileResult = await fetchMeProfile();
	const profileFetchFailed = profileResult === PROFILE_FETCH_FAILED;
	const profile: MeProfile = profileFetchFailed ? null : profileResult;
	// Only gate when /profiles/me succeeded — API failures must not replay onboarding.
	if (!profileFetchFailed && patronNeedsOnboarding(profile)) {
		redirect("/onboarding");
	}

	const impersonatedBy = session.session.impersonatedBy ?? null;
	// While impersonating, `session.user` is the impersonated account.
	const impersonatedName =
		session.user.name || session.user.email || "this account";

	return (
		<PatronEntitlementsProviderFromProfile profile={profile}>
			<AppThemeShell
				initialAppearance={profile?.preferences ?? null}
				isPro={Boolean(profile?.isPro)}
			>
				{impersonatedBy ? (
					<ImpersonationBanner name={impersonatedName} />
				) : null}
				<VerifyEmailBanner session={session} />
				<AppPatronAudioScope gamificationWatchers>
					<NotificationsInboxProvider>
						<NsfwSettingsProvider
							isBlurOn={readBlurNsfwPostersPref(profile?.preferences)}
							showsAdultContent={
								readShowAdultContentPref(profile?.preferences) &&
								patronMeetsAdultAgeGate(profile?.birthDate ?? "")
							}
						>
							<AppShell user={buildPatronNavUser(session, profile)}>
								<RealtimeRootProvider userId={session.user.id}>
									<InboxRealtimeSubscriber userId={session.user.id} />
									{/* Staff impersonating must not write their own zone onto the patron. */}
									{impersonatedBy ? null : <TimeZoneSync />}
									<SteamDiaryPrompt />
									<PatronActivityProvider>
										<PatronOnlineProvider viewerHandle={profile?.handle}>
											<SettingsLayer settings={settings}>
												<LobbyChromeHost
													user={buildPatronNavUserOrNull(session, profile)}
												>
													{children}
												</LobbyChromeHost>
											</SettingsLayer>
										</PatronOnlineProvider>
									</PatronActivityProvider>
								</RealtimeRootProvider>
							</AppShell>
						</NsfwSettingsProvider>
					</NotificationsInboxProvider>
				</AppPatronAudioScope>
			</AppThemeShell>
		</PatronEntitlementsProviderFromProfile>
	);
}
