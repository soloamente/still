"use client";

import type { PlanTierId } from "@still/plans";
import {
	DropdownMenuGroup,
	DropdownMenuItem,
} from "@still/ui/components/dropdown-menu";
import IconAwardFill from "@still/ui/icons/award-fill";
import IconFeedbackInbox from "@still/ui/icons/feedback-inbox";
import IconFeedbackSend from "@still/ui/icons/feedback-send";
import IconGear from "@still/ui/icons/gear";
import IconLockFill from "@still/ui/icons/lock-fill";
import IconYearInFilm from "@still/ui/icons/year-in-film";
import { cn } from "@still/ui/lib/utils";
import { useRouter } from "next/navigation";
import { useRef } from "react";

import { AccountMenuDiscordActivity } from "@/components/app/account-menu-discord-activity";
import { AccountMenuThemePicker } from "@/components/app/account-menu-theme-picker";
import { AccountMenuUpgradePlanButton } from "@/components/app/account-menu-upgrade-plan-button";
import { useFeedbackDrawer } from "@/components/feedback/feedback-drawer-provider";
import { PatronPortraitWithAura } from "@/components/profile/patron-portrait-with-aura";
import { authClient } from "@/lib/auth-client";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { ME_ACCOUNT_SETTINGS_HOME_HREF } from "@/lib/me-account-nav";
import { inferAnimatedFromProfileUrl } from "@/lib/profile-media";
import type { StaffRole } from "@/lib/staff-role-labels";

/** Session + profile fields needed for the Mobbin-style account surface (nav + home header). */
export type AccountMenuUser = {
	id: string;
	name: string;
	image: string | null;
	handle: string;
	email?: string | null;
	/** Polar / billing hook — badge stays hidden until we wire subscription state. */
	isPro?: boolean;
	avatarIsAnimated?: boolean;
	planTier?: PlanTierId | string | null;
	staffRole?: StaffRole | null;
};

type AppUserAccountMenuBodyProps = {
	user: AccountMenuUser;
	/** When false, MetalFx stays unmounted (dropdown closed). */
	menuOpen?: boolean;
};

/**
 * Inset menu rows — 16px copy, generous horizontal padding.
 * Hover uses `bg-background` (canvas), not `bg-card`: popover and card share `--surface-raised`.
 */
export const accountMenuItemClassName = cn(
	"gap-2.5 rounded-[1.75rem] px-5 py-3 text-base text-foreground transition-colors duration-200 ease-out motion-reduce:transition-none",
	"not-data-[variant=destructive]:focus:bg-background not-data-[variant=destructive]:focus:text-foreground not-data-[variant=destructive]:focus:**:text-foreground",
	"not-data-[variant=destructive]:[@media(hover:hover)]:hover:bg-background",
);

/** Primary destinations — same weight and inset rhythm as Sign out (without destructive chrome). */
export const accountMenuPrimaryItemClassName = cn(
	accountMenuItemClassName,
	"font-semibold",
);

/** Rows inside a `bg-background` inset group — hover lifts to `bg-card` on the popover canvas. */
const accountMenuItemOnBackgroundClassName = cn(
	accountMenuItemClassName,
	"not-data-[variant=destructive]:focus:bg-card not-data-[variant=destructive]:focus:text-foreground not-data-[variant=destructive]:focus:**:text-foreground",
	"not-data-[variant=destructive]:[@media(hover:hover)]:hover:bg-card",
);

const accountMenuPrimaryOnBackgroundClassName = cn(
	accountMenuItemOnBackgroundClassName,
	"font-semibold",
);

/** Inset canvas block for grouped patron routes (replaces separator dividers). */
const accountMenuBackgroundGroupClassName =
	"rounded-[1.75rem] bg-background p-1.5";

/**
 * Floating menus — `bg-popover` (`--surface-overlay`) so panels read above page
 * `bg-card` catalogue shells without blending into the canvas.
 */
export const accountMenuContentClassName = cn(
	"!rounded-[2.5rem] w-[min(100vw-2rem,20rem)] min-w-[280px] max-w-[320px] overflow-hidden",
	"border-0 bg-popover px-4 pt-3 pb-4 text-base text-popover-foreground shadow-mobbin-xl ring-1 ring-foreground/10",
);

/**
 * Rich account dropdown body: identity block, primary patron routes, settings, sign out.
 */
const STAFF_ROLES = ["owner", "admin", "moderator", "support"];

export function AppUserAccountMenuBody({
	user,
	menuOpen = true,
}: AppUserAccountMenuBodyProps) {
	const router = useRouter();
	const viewProfileRef = useRef<HTMLButtonElement>(null);
	const { data: session } = authClient.useSession();
	const { openCompose, openFeedbackList } = useFeedbackDrawer();
	const isStaff = STAFF_ROLES.includes(session?.user?.role ?? "user");

	const go = (path: string) => {
		router.push(path);
	};

	const secondaryLine = user.email?.trim() || `@${user.handle}`;

	return (
		<>
			{/* Identity — avatar row + profile CTA on raised card (home / detail token rhythm). */}
			<div className="pt-1 pb-1">
				<div className="flex items-start gap-3">
					<PatronPortraitWithAura
						handle={user.handle}
						avatarUrl={user.image}
						name={user.name}
						width={36}
						height={36}
						className="size-9 shrink-0 rounded-full text-[10px]"
						isAnimated={inferAnimatedFromProfileUrl(
							user.image,
							user.avatarIsAnimated,
						)}
						planTier={user.planTier ?? null}
						staffRole={user.staffRole ?? null}
						presencePicker="start"
					/>
					<div className="min-w-0 flex-1">
						<div className="flex flex-col gap-0">
							<div className="flex min-w-0 items-center gap-2 leading-none">
								<p
									className="min-w-0 flex-1 truncate font-semibold text-base text-foreground"
									title={user.name}
								>
									{user.name || "Member"}
								</p>
							</div>
							<p
								className="truncate text-muted-foreground text-sm leading-none"
								title={secondaryLine}
							>
								{secondaryLine}
							</p>
						</div>
					</div>
				</div>
				<AccountMenuDiscordActivity
					handle={user.handle}
					menuOpen={menuOpen}
					className="w-full"
				/>
				<button
					ref={viewProfileRef}
					type="button"
					className={cn(
						"mt-4 w-full rounded-full bg-background py-3 font-medium text-foreground transition-colors duration-200 ease-out active:scale-[0.98] motion-reduce:transition-none",
						DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
					)}
					onClick={() => go(`/profile/${user.handle}`)}
				>
					View profile
				</button>
				<AccountMenuUpgradePlanButton
					planTier={user.planTier ?? null}
					effectActive={menuOpen}
					reflectionTargets={[viewProfileRef]}
				/>
			</div>

			<div className={cn(accountMenuBackgroundGroupClassName, "mt-1")}>
				<AccountMenuThemePicker className="pb-1" />
				<DropdownMenuGroup className="p-0">
					<DropdownMenuItem
						className={accountMenuPrimaryOnBackgroundClassName}
						onClick={() => go("/achievements")}
					>
						<IconAwardFill size="20px" className="size-5 shrink-0 opacity-90" />
						Achievements
					</DropdownMenuItem>
					<DropdownMenuItem
						className={accountMenuPrimaryOnBackgroundClassName}
						onClick={() => go("/year")}
					>
						<IconYearInFilm
							size="20px"
							className="size-5 shrink-0 opacity-90"
						/>
						Year in film
					</DropdownMenuItem>
					<DropdownMenuItem
						className={accountMenuItemOnBackgroundClassName}
						onClick={() => go(ME_ACCOUNT_SETTINGS_HOME_HREF)}
					>
						<IconGear size="20px" className="size-5 shrink-0 opacity-80" />
						Settings
					</DropdownMenuItem>
					<DropdownMenuItem
						className={accountMenuItemOnBackgroundClassName}
						onClick={() => openCompose()}
					>
						<IconFeedbackSend
							size="20px"
							className="size-5 shrink-0 opacity-80"
						/>
						Send feedback
					</DropdownMenuItem>
					<DropdownMenuItem
						className={accountMenuItemOnBackgroundClassName}
						onClick={() => openFeedbackList()}
					>
						<IconFeedbackInbox
							size="20px"
							className="size-5 shrink-0 opacity-80"
						/>
						My feedback
					</DropdownMenuItem>
					{isStaff ? (
						<DropdownMenuItem
							className={accountMenuItemOnBackgroundClassName}
							onClick={() => go("/staff")}
						>
							<IconLockFill
								size="20px"
								className="size-5 shrink-0 opacity-80"
							/>
							Staff
						</DropdownMenuItem>
					) : null}
				</DropdownMenuGroup>
			</div>

			{/* <DropdownMenuGroup className="p-0">
				<DropdownMenuItem
					className="rounded-none px-4 py-3.5 text-base"
					onClick={() => goHash("#pro")}
				>
					Pricing
				</DropdownMenuItem>
				<DropdownMenuItem
					className="rounded-none px-4 py-3.5 text-base"
					onClick={() => go("/news")}
				>
					Changelog
				</DropdownMenuItem>
				<DropdownMenuItem
					className="rounded-none px-4 py-3.5 text-base"
					onClick={() => goHash("#community")}
				>
					Blog
				</DropdownMenuItem>
				<DropdownMenuItem
					className="rounded-none px-4 py-3.5 text-base"
					onClick={() => openExternal("https://still.app")}
				>
					<span className="flex-1 text-left">Careers</span>
					<ExternalLink className="size-3.5 shrink-0 opacity-60" aria-hidden />
				</DropdownMenuItem>
				<DropdownMenuItem
					className="rounded-none px-4 py-3.5 text-base"
					onClick={() => goHash("#pro")}
				>
					<span className="flex-1 text-left">Merch</span>
					<span className="mr-1 rounded bg-muted px-1.5 py-px font-medium text-[10px] text-muted-foreground">
						New
					</span>
					<ExternalLink className="size-3.5 shrink-0 opacity-60" aria-hidden />
				</DropdownMenuItem>
				<DropdownMenuItem
					className="rounded-none px-4 py-3.5 text-base"
					onClick={() =>
						openExternal(
							"mailto:hello@still.app?subject=Sense%20support&body=How%20can%20we%20help%3F",
						)
					}
				>
					<span className="flex-1 text-left">Support</span>
					<ExternalLink className="size-3.5 shrink-0 opacity-60" aria-hidden />
				</DropdownMenuItem>
			</DropdownMenuGroup> */}

			<DropdownMenuGroup className={cn("mt-2 p-0")}>
				<DropdownMenuItem
					className={cn(
						accountMenuItemClassName,
						"font-semibold",
						"justify-center bg-destructive/10 text-center data-[variant=destructive]:focus:bg-destructive/10",
					)}
					variant="destructive"
					onClick={() =>
						authClient.signOut({
							fetchOptions: {
								onSuccess: () => {
									router.replace("/");
									router.refresh();
								},
							},
						})
					}
				>
					Sign out
				</DropdownMenuItem>
			</DropdownMenuGroup>

			{/* Legal + social — compact footer row (borderless; separator above already divides the block). */}
			{/* <div className="px-4 py-3">
				<div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
					<div className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
						<Link
							href="/"
							className="[@media(hover:hover)]:hover:text-foreground"
						>
							Privacy
						</Link>
						<span aria-hidden className="text-border">
							·
						</span>
						<Link
							href="/"
							className="[@media(hover:hover)]:hover:text-foreground"
						>
							Terms
						</Link>
						<span aria-hidden className="text-border">
							·
						</span>
						<span className="tabular-nums">
							© {new Date().getFullYear()} Sense
						</span>
					</div>
					<Link
						href="https://x.com"
						target="_blank"
						rel="noopener noreferrer"
						className="text-foreground [@media(hover:hover)]:hover:opacity-80"
					>
						<svg
							viewBox="0 0 24 24"
							className="size-4"
							fill="currentColor"
							role="img"
							aria-label="Sense on X (opens in new tab)"
						>
							<path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
						</svg>
					</Link>
				</div>
			</div> */}
		</>
	);
}
