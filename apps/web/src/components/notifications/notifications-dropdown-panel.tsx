"use client";

import { Skeleton } from "@still/ui/components/skeleton";
import IconBell from "@still/ui/icons/bell";
import { cn } from "@still/ui/lib/utils";
import { useMemo, useRef } from "react";
import { NotificationRecommendationRow } from "@/components/notifications/notification-recommendation-row";
import {
	type NotificationPreviewRow,
	NotificationRow,
} from "@/components/notifications/notification-row";
import { NotificationTasteChallengeRow } from "@/components/notifications/notification-taste-challenge-row";
import { NotificationsInboxFilterChips } from "@/components/notifications/notifications-inbox-filter-chips";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import type { NotificationsInboxFilter } from "@/lib/notifications-inbox-filter";
import { useSheetScrollFades } from "@/lib/use-sheet-scroll-fades";

export type { NotificationPreviewRow };

const panelPillClassName = cn(
	"shrink-0 rounded-full bg-background px-3 py-1.5 font-medium text-foreground text-sm transition-colors duration-200 ease-out active:scale-[0.98] motion-reduce:transition-none",
	DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
);

/** `popup` hangs off the bell; `drawer` fills a bottom sheet. */
type NotificationsPanelLayout = "popup" | "drawer";

function NotificationMenuScrims({
	layout,
	showHeaderFade,
	showFooterFade,
}: {
	layout: NotificationsPanelLayout;
	showHeaderFade: boolean;
	showFooterFade: boolean;
}) {
	const isDrawer = layout === "drawer";
	return (
		<>
			<div
				aria-hidden
				className={cn(
					"pointer-events-none absolute inset-x-0 top-0 z-10 h-14 bg-linear-to-b from-25% to-transparent transition-opacity duration-200 motion-reduce:transition-none",
					isDrawer ? "from-card via-card/85" : "from-popover via-popover/85",
					showHeaderFade ? "opacity-100" : "opacity-0",
				)}
			/>
			<div
				aria-hidden
				className={cn(
					"pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 bg-linear-to-t from-15% to-transparent transition-opacity duration-200 motion-reduce:transition-none",
					isDrawer
						? "from-card/95 via-card/25"
						: "from-popover/95 via-popover/25",
					showFooterFade ? "opacity-100" : "opacity-0",
				)}
			/>
		</>
	);
}

function NotificationPreviewSkeleton() {
	return (
		<div className="space-y-1 px-0.5" aria-hidden>
			{[0, 1, 2, 3].map((key) => (
				<div key={key} className="flex items-center gap-3 p-3">
					<Skeleton className="size-11 shrink-0 rounded-full bg-background" />
					<div className="min-w-0 flex-1 space-y-2 py-0.5">
						<Skeleton className="h-4 w-[78%] rounded-full bg-background" />
						<Skeleton className="h-3 w-[52%] rounded-full bg-background/80" />
					</div>
				</div>
			))}
		</div>
	);
}

function NotificationScrollList({
	rows,
	onRowActivate,
	onTasteChallengeAccept,
	onTasteChallengeDecline,
	onRowMarkRead,
	onBeforeSheetOpen,
	loading,
	emptyTitle,
	emptyBody,
	layout,
}: {
	rows: NotificationPreviewRow[];
	onRowActivate: (row: NotificationPreviewRow) => void;
	onTasteChallengeAccept?: (row: NotificationPreviewRow) => void;
	onTasteChallengeDecline?: (row: NotificationPreviewRow) => void;
	onRowMarkRead?: (row: NotificationPreviewRow) => void;
	onBeforeSheetOpen?: () => void;
	loading: boolean;
	emptyTitle: string;
	emptyBody: string;
	layout: NotificationsPanelLayout;
}) {
	const isDrawer = layout === "drawer";
	const scrollRef = useRef<HTMLDivElement>(null);
	const contentKey = rows.map((r) => r.id).join("|");
	const { showHeaderFade, showFooterFade } = useSheetScrollFades(
		scrollRef,
		rows.length > 0,
		contentKey,
	);

	if (loading && rows.length === 0) {
		return <NotificationPreviewSkeleton />;
	}

	if (rows.length === 0) {
		return (
			<div className="py-8 text-center" role="status">
				<span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-background text-foreground">
					<IconBell aria-hidden />
				</span>
				<p className="mt-3 font-medium text-base text-foreground">
					{emptyTitle}
				</p>
				<p className="mx-auto mt-1 max-w-[16rem] text-balance text-muted-foreground text-sm leading-relaxed">
					{emptyBody}
				</p>
			</div>
		);
	}

	return (
		<div
			className={cn(
				"relative min-h-0 overflow-hidden",
				isDrawer ? "flex flex-1 flex-col" : "rounded-[2.5rem]",
			)}
		>
			<NotificationMenuScrims
				layout={layout}
				showHeaderFade={showHeaderFade}
				showFooterFade={showFooterFade}
			/>
			<div
				ref={scrollRef}
				data-lenis-prevent
				className={cn(
					"scrollbar-none min-h-0 touch-pan-y overflow-y-auto overscroll-y-contain px-1 py-0.5 [-webkit-overflow-scrolling:touch]",
					isDrawer ? "flex-1" : "max-h-[min(56vh,26rem)]",
				)}
			>
				<div className="space-y-0.5 py-1.5">
					{rows.map((row) =>
						row.kind === "taste.challenge" &&
						onTasteChallengeAccept &&
						onTasteChallengeDecline ? (
							<NotificationTasteChallengeRow
								key={row.id}
								row={row}
								onAccept={onTasteChallengeAccept}
								onDecline={onTasteChallengeDecline}
							/>
						) : row.kind === "recommendation.received" && onRowMarkRead ? (
							<NotificationRecommendationRow
								key={row.id}
								row={row}
								onOpen={onRowActivate}
								onMarkRead={onRowMarkRead}
								onBeforeSheetOpen={onBeforeSheetOpen}
							/>
						) : (
							<NotificationRow key={row.id} row={row} onOpen={onRowActivate} />
						),
					)}
				</div>
			</div>
		</div>
	);
}

/**
 * The inbox, with home-style filter chips. Shown in the bell popup and the phone drawer.
 */
export function NotificationsDropdownPanel({
	authenticated,
	loading,
	rows,
	filter,
	onFilterChange,
	hasUnread,
	onMarkAllRead,
	onRowActivate,
	onTasteChallengeAccept,
	onTasteChallengeDecline,
	onRowMarkRead,
	onBeforeSheetOpen,
	onSignIn,
	layout = "popup",
}: {
	authenticated: boolean;
	loading: boolean;
	rows: NotificationPreviewRow[];
	filter: NotificationsInboxFilter;
	onFilterChange: (next: NotificationsInboxFilter) => void;
	hasUnread: boolean;
	onMarkAllRead: () => void;
	onRowActivate: (row: NotificationPreviewRow) => void;
	onTasteChallengeAccept?: (row: NotificationPreviewRow) => void;
	onTasteChallengeDecline?: (row: NotificationPreviewRow) => void;
	/** Recommendation row actions mark read without navigating. */
	onRowMarkRead?: (row: NotificationPreviewRow) => void;
	/** Close the host menu before an action opens a sheet on top. */
	onBeforeSheetOpen?: () => void;
	onSignIn: () => void;
	layout?: NotificationsPanelLayout;
}) {
	const sorted = useMemo(
		() =>
			[...rows].sort(
				(a, b) =>
					new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
			),
		[rows],
	);

	const filtered = useMemo(() => {
		if (filter === "unread") return sorted.filter((r) => !r.readAt);
		return sorted.filter((r) => Boolean(r.readAt));
	}, [sorted, filter]);

	if (!authenticated) {
		return (
			<div className="space-y-3 pt-1">
				<div className="py-4 text-center">
					<span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-background text-foreground">
						<IconBell aria-hidden />
					</span>
					<p className="mt-3 font-medium text-base text-foreground">
						Sign in for activity
					</p>
					<p className="mx-auto mt-1 max-w-[16rem] text-balance text-muted-foreground text-sm leading-relaxed">
						Follows, replies, and badges appear here once you are in the booth.
					</p>
				</div>
				<button
					type="button"
					className={cn(panelPillClassName, "w-full")}
					onClick={onSignIn}
				>
					Sign in
				</button>
			</div>
		);
	}

	const emptyCopy =
		filter === "unread"
			? {
					title: "Inbox clear",
					body: "New follows, replies, and badges will show up here.",
				}
			: {
					title: "No archived notes",
					body: "Open a notification from Unread and it moves into this archive.",
				};

	return (
		<div
			className={cn(
				"flex min-h-0 flex-col gap-2",
				layout === "drawer" && "flex-1",
			)}
		>
			<NotificationsInboxFilterChips
				active={filter}
				onChange={onFilterChange}
			/>

			<NotificationScrollList
				rows={filtered}
				onRowActivate={onRowActivate}
				onTasteChallengeAccept={onTasteChallengeAccept}
				onTasteChallengeDecline={onTasteChallengeDecline}
				onRowMarkRead={onRowMarkRead}
				onBeforeSheetOpen={onBeforeSheetOpen}
				loading={loading}
				emptyTitle={emptyCopy.title}
				emptyBody={emptyCopy.body}
				layout={layout}
			/>

			{filter === "unread" && hasUnread ? (
				<div className="flex justify-end pt-0.5">
					<button
						type="button"
						className={panelPillClassName}
						onClick={onMarkAllRead}
					>
						Mark all read
					</button>
				</div>
			) : null}
		</div>
	);
}
