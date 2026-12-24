"use client";

import type { PlanTierId } from "@still/plans";
import IconBell from "@still/ui/icons/bell";
import IconHomeFilled from "@still/ui/icons/home-filled";
import { cn } from "@still/ui/lib/utils";
import { Plus, Search, UserRound } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useCallback, useState } from "react";
import { isActive, shouldHideMobileTabBar } from "@/components/app/mobile-nav";
import { MobileYouSheet } from "@/components/app/mobile-you-sheet";
import { NavUserAvatar } from "@/components/app/nav-user-avatar";
import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import { useQuickLog } from "@/components/log/quick-log-sheet";
import { MobileInboxSheet } from "@/components/notifications/mobile-inbox-sheet";
import { useNotificationsInboxOptional } from "@/components/notifications/notifications-inbox-provider";
import { useCatalogSearchDialog } from "@/lib/catalog-search-dialog-store";
import { DETAIL_MOTION_PRESSABLE_CLASS } from "@/lib/detail-action-motion";

import { useDismissSheetOnRouteChange } from "@/lib/use-dismiss-sheet-on-route-change";

type TabUser = {
	id: string;
	name: string;
	image: string | null;
	handle: string;
	email?: string | null;
	isPro?: boolean;
	avatarIsAnimated?: boolean;
	planTier?: PlanTierId | string | null;
	staffRole?: import("@/lib/staff-role-labels").StaffRole | null;
};

/** Shared tap target — icon-only; label stays available to screen readers. */
const tabSlotClass =
	"relative flex size-10 shrink-0 items-center justify-center rounded-full font-medium text-sm transition-colors duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

function MobileTabSlot({
	active,
	label,
	children,
	className,
	showPill,
	pillTransition,
}: {
	active: boolean;
	label: string;
	children: ReactNode;
	className?: string;
	showPill: boolean;
	pillTransition:
		| { duration: number }
		| {
				type: "tween";
				duration: number;
				ease: readonly [number, number, number, number];
		  };
}) {
	return (
		<span
			className={cn(
				tabSlotClass,
				active
					? "text-foreground"
					: "text-muted-foreground [@media(hover:hover)]:hover:text-foreground/90",
				className,
			)}
		>
			{showPill ? (
				<motion.span
					layoutId="mobile-tab-bar-pill"
					className="absolute inset-0 z-0 rounded-full bg-card"
					transition={pillTransition}
				/>
			) : null}
			<span className="relative z-10 flex items-center justify-center">
				{children}
			</span>
			<span className="sr-only">{label}</span>
		</span>
	);
}

export function MobileTabBar({ user }: { user: TabUser | null }) {
	const pathname = usePathname();
	const reduceMotion = useReducedMotion();
	const requestCatalogSearch = useCatalogSearchDialog((s) => s.requestOpen);
	const openQuickLog = useQuickLog((s) => s.open);
	const inbox = useNotificationsInboxOptional();
	const hasUnreadInbox = Boolean(user) && (inbox?.unreadCount ?? 0) > 0;
	const [inboxOpen, setInboxOpen] = useState(false);
	const [youOpen, setYouOpen] = useState(false);
	const closeYouSheet = useCallback(() => setYouOpen(false), []);
	// Hub links navigate underneath — close the You sheet when the route changes.
	useDismissSheetOnRouteChange(youOpen, closeYouSheet);

	const homeActive = isActive(pathname, "/home");
	const isGuest = !user;
	const isSheetOpen = youOpen || inboxOpen;

	const pillTransition = reduceMotion
		? { duration: 0 }
		: {
				type: "tween" as const,
				duration: 0.22,
				ease: [0.165, 0.84, 0.44, 1] as const,
			};

	// Leaf detail pages own their bottom action bar — don't stack the tab bar.
	if (shouldHideMobileTabBar(pathname)) return null;

	return (
		<>
			{/*
				Pill-sized fixed nav — no full-width pointer-events pass-through layer.
				Matches home chip track: `rounded-full bg-background p-1` + sliding `bg-card`.
			*/}
			<nav
				aria-label="Primary"
				data-toast-avoid
				className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-50 w-[min(calc(100%-1.5rem),22rem)] -translate-x-1/2 md:hidden"
			>
				<div
					className="relative flex items-center justify-between gap-0.5 overflow-hidden rounded-full bg-background p-1"
					role="toolbar"
				>
					{/* Home */}
					<Link
						href="/home"
						aria-current={homeActive ? "page" : undefined}
						aria-label="Home"
						className={cn("relative z-10", DETAIL_MOTION_PRESSABLE_CLASS)}
					>
						<MobileTabSlot
							active={homeActive && !isSheetOpen}
							label="Home"
							showPill={homeActive && !isSheetOpen}
							pillTransition={pillTransition}
						>
							<IconHomeFilled
								size="20px"
								className="size-5 shrink-0"
								aria-hidden
							/>
						</MobileTabSlot>
					</Link>

					{/* Search */}
					<button
						type="button"
						className={cn("relative z-10", DETAIL_MOTION_PRESSABLE_CLASS)}
						onClick={() => requestCatalogSearch()}
						aria-label="Search films, TV, and people"
					>
						<MobileTabSlot
							active={false}
							label="Search"
							showPill={false}
							pillTransition={pillTransition}
						>
							<Search className="size-5" aria-hidden />
						</MobileTabSlot>
					</button>

					{/* Log — guests open the account dialog; patrons open quick log. */}
					<button
						type="button"
						className={cn(
							"relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.96] motion-reduce:active:scale-100",
							DETAIL_MOTION_PRESSABLE_CLASS,
						)}
						onClick={() => {
							if (isGuest) {
								openGuestAccountDialog();
								return;
							}
							openQuickLog();
						}}
						aria-label="Log a film"
					>
						<Plus className="size-5" aria-hidden />
					</button>

					{/* Inbox — guests open the account dialog; patrons open the drawer. */}
					{isGuest ? (
						<button
							type="button"
							className={cn("relative z-10", DETAIL_MOTION_PRESSABLE_CLASS)}
							onClick={() => openGuestAccountDialog()}
							aria-label="Inbox"
						>
							<MobileTabSlot
								active={false}
								label="Inbox"
								showPill={false}
								pillTransition={pillTransition}
							>
								<IconBell size="20px" className="size-5 shrink-0" aria-hidden />
							</MobileTabSlot>
						</button>
					) : (
						<button
							type="button"
							className={cn("relative z-10", DETAIL_MOTION_PRESSABLE_CLASS)}
							onClick={() => setInboxOpen(true)}
							aria-haspopup="dialog"
							aria-expanded={inboxOpen}
							aria-label={
								hasUnreadInbox ? "Inbox, unread notifications" : "Inbox"
							}
						>
							<MobileTabSlot
								active={inboxOpen}
								label="Inbox"
								showPill={inboxOpen}
								pillTransition={pillTransition}
							>
								<span className="relative">
									<IconBell
										size="20px"
										className="size-5 shrink-0"
										aria-hidden
									/>
									{hasUnreadInbox ? (
										<span
											className="absolute top-0 right-0 size-2 rounded-full bg-desert-orange ring-2 ring-background"
											aria-hidden
										/>
									) : null}
								</span>
							</MobileTabSlot>
						</button>
					)}

					{/* You — guests open the account dialog; patrons open the hub sheet. */}
					<button
						type="button"
						className={cn("relative z-10", DETAIL_MOTION_PRESSABLE_CLASS)}
						onClick={() => {
							if (isGuest) {
								openGuestAccountDialog();
								return;
							}
							setYouOpen(true);
						}}
						aria-haspopup={isGuest ? undefined : "dialog"}
						aria-expanded={isGuest ? undefined : youOpen}
						aria-label={isGuest ? "Sign in" : "Your account and destinations"}
					>
						<MobileTabSlot
							active={!isGuest && youOpen}
							label="You"
							showPill={!isGuest && youOpen}
							pillTransition={pillTransition}
						>
							{user ? (
								<NavUserAvatar
									src={user.image}
									name={user.name}
									handle={user.handle}
									size="compact"
									isAnimated={user.avatarIsAnimated ?? false}
									planTier={user.planTier ?? null}
									staffRole={user.staffRole ?? null}
								/>
							) : (
								<UserRound className="size-5" aria-hidden />
							)}
						</MobileTabSlot>
					</button>
				</div>
			</nav>

			{user && inbox ? (
				<MobileInboxSheet
					open={inboxOpen}
					onClose={() => setInboxOpen(false)}
				/>
			) : null}
			{user ? (
				<MobileYouSheet
					open={youOpen}
					onClose={() => setYouOpen(false)}
					user={user}
				/>
			) : null}
		</>
	);
}
