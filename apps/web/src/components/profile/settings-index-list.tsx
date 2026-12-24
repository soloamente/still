"use client";

import { ChevronRightGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronRightGlyph18";
import Link from "next/link";

import { MeAccountNavIcon } from "@/components/profile/me-account-nav-icon";
import { PatronPortraitAvatar } from "@/components/profile/patron-portrait-avatar";
import { useSettingsForm } from "@/components/profile/settings-form-context";
import { SettingsSectionLink } from "@/components/profile/settings-surface-context";
import { APP_THEME_LIST } from "@/lib/app-themes";
import { CATALOG_WATCH_REGION_OPTIONS } from "@/lib/catalog-watch-region-options";
import {
	ME_ACCOUNT_NAV_GROUPS,
	type MeAccountNavHref,
} from "@/lib/me-account-nav";
import { SUBSCRIPTION_TIER_LABELS } from "@/lib/subscription-identity-card";

function watchRegionLabel(region: string): string {
	if (!region) return "No region yet";
	if (region === "ALL") return "All countries";
	return (
		CATALOG_WATCH_REGION_OPTIONS.find((option) => option.value === region)
			?.label ?? region
	);
}

/** Phone home of Settings: every section, with what it is set to now. */
export function SettingsIndexList() {
	const { profile, values, draft, effectiveTier } = useSettingsForm();
	const notifications = Object.values(values.notificationPrefs);
	const name = draft.displayName.trim() || profile.handle;

	const current: Record<MeAccountNavHref, string> = {
		"/me/settings/profile": "Name, bio, photos",
		"/me/settings/privacy": values.isPrivate ? "Private" : "Public",
		"/me/settings/connections": "Discord, Steam",
		"/me/settings/appearance":
			APP_THEME_LIST.find((theme) => theme.className === values.appTheme)
				?.label ?? "",
		"/me/settings/catalogue": watchRegionLabel(values.catalogTmdbWatchRegion),
		"/me/settings/notifications": `${notifications.filter(Boolean).length} of ${notifications.length} on`,
		"/me/settings/security": "Sign-in, devices",
		"/me/settings/subscription": SUBSCRIPTION_TIER_LABELS[effectiveTier],
		"/me/settings/data": "Import, export",
	};

	return (
		<nav aria-label="Settings sections" className="flex flex-col gap-8 pb-24">
			<Link
				href={`/profile/${profile.handle}`}
				className="flex items-center gap-4 rounded-mobbin-3xl px-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
			>
				<span className="relative size-16 shrink-0 overflow-hidden rounded-full">
					<PatronPortraitAvatar
						handle={profile.handle}
						avatarUrl={profile.hasAvatar ? "committed" : null}
						name={name}
						width={64}
						height={64}
						className="size-full"
					/>
				</span>
				<span className="min-w-0">
					<span className="block truncate font-semibold text-foreground text-xl tracking-tight">
						{name}
					</span>
					<span className="block truncate text-muted-foreground text-sm">
						@{profile.handle}
					</span>
				</span>
			</Link>
			{ME_ACCOUNT_NAV_GROUPS.map((group) => (
				<div key={group.label} className="flex flex-col gap-2">
					<h2 className="px-5 text-muted-foreground text-sm">{group.label}</h2>
					<ul className="rounded-mobbin-3xl bg-background p-1.5">
						{group.items.map((item) => (
							<li key={item.href}>
								<SettingsSectionLink
									href={item.href}
									className="flex min-h-13 items-center gap-3 rounded-[1.125rem] px-3.5 outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ring active:bg-foreground/8"
								>
									<MeAccountNavIcon href={item.href} />
									<span className="shrink-0 font-medium text-base text-foreground">
										{item.label}
									</span>
									<span className="min-w-0 flex-1 truncate text-right text-muted-foreground text-sm tabular-nums">
										{current[item.href]}
									</span>
									<ChevronRightGlyph18
										aria-hidden
										className="size-4 shrink-0 text-muted-foreground/70"
									/>
								</SettingsSectionLink>
							</li>
						))}
					</ul>
				</div>
			))}
		</nav>
	);
}
