"use client";

import { cn } from "@still/ui/lib/utils";
import { motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";

import { MeAccountNavIcon } from "@/components/profile/me-account-nav-icon";
import { SettingsSectionLink } from "@/components/profile/settings-surface-context";
import {
	isMeAccountNavActive,
	ME_ACCOUNT_NAV_GROUPS,
} from "@/lib/me-account-nav";

const ME_ACCOUNT_TAB_PILL_LAYOUT_ID = "me-account-tab-pill";

/** Desktop settings rail. Phones get `SettingsIndexList` instead. */
export function MeAccountNav() {
	const pathname = usePathname() ?? "";
	const reduceMotion = useReducedMotion();
	const pillTransition = reduceMotion
		? { duration: 0 }
		: { type: "spring" as const, stiffness: 420, damping: 34 };

	return (
		<nav aria-label="Settings" className="flex w-full min-w-0 flex-col gap-4">
			{ME_ACCOUNT_NAV_GROUPS.map((group) => (
				<div key={group.label} className="flex flex-col gap-0.5">
					<p className="px-3.5 pt-1.5 pb-1 text-muted-foreground text-xs">
						{group.label}
					</p>
					{group.items.map((tab) => {
						const active = isMeAccountNavActive(pathname, tab.href);
						return (
							<SettingsSectionLink
								key={tab.href}
								href={tab.href}
								aria-current={active ? "page" : undefined}
								className={cn(
									"relative flex min-h-10 items-center rounded-full px-3.5 font-medium text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
									"transition-colors duration-200 ease-out motion-reduce:transition-none",
									active
										? "text-foreground"
										: "text-muted-foreground [@media(hover:hover)]:hover:text-foreground",
								)}
							>
								{active ? (
									<motion.span
										layoutId={ME_ACCOUNT_TAB_PILL_LAYOUT_ID}
										className="absolute inset-0 rounded-full bg-card"
										transition={pillTransition}
									/>
								) : null}
								<span className="relative z-10 flex min-w-0 items-center gap-2.5">
									<MeAccountNavIcon href={tab.href} />
									<span className="truncate">{tab.label}</span>
								</span>
							</SettingsSectionLink>
						);
					})}
				</div>
			))}
		</nav>
	);
}
