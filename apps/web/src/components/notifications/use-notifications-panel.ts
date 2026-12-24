"use client";

import { useRouter } from "next/navigation";
import { type ComponentProps, useState } from "react";

import type {
	NotificationPreviewRow,
	NotificationsDropdownPanel,
} from "@/components/notifications/notifications-dropdown-panel";
import { useNotificationsInbox } from "@/components/notifications/notifications-inbox-provider";
import { notificationPayloadHref } from "@/lib/notification-href";
import type { NotificationsInboxFilter } from "@/lib/notifications-inbox-filter";
import { toast } from "@/lib/toast";

type NotificationsPanelProps = Omit<
	ComponentProps<typeof NotificationsDropdownPanel>,
	"authenticated" | "hasUnread" | "layout"
>;

/** What the inbox panel does, for the bell popup and the phone drawer. */
export function useNotificationsPanel(close: () => void): {
	panelProps: NotificationsPanelProps;
	refresh: () => void;
	unreadCount: number;
} {
	const router = useRouter();
	const { rows, unreadCount, loading, refresh, markOneRead, markAllRead } =
		useNotificationsInbox();
	const [filter, setFilter] = useState<NotificationsInboxFilter>("unread");

	function handleRowActivate(row: NotificationPreviewRow) {
		if (row.kind === "taste.challenge") return;
		void markOneRead(row);
		const href = notificationPayloadHref(row.payload);
		if (href) {
			close();
			router.push(href);
		}
	}

	function handleTasteChallengeAccept(row: NotificationPreviewRow) {
		void markOneRead(row);
		const href = notificationPayloadHref(row.payload);
		close();
		if (href) router.push(href);
	}

	function handleTasteChallengeDecline(row: NotificationPreviewRow) {
		void markOneRead(row);
		close();
		toast.message("Challenge dismissed");
	}

	return {
		unreadCount,
		refresh: () => void refresh(),
		panelProps: {
			loading,
			rows,
			filter,
			onFilterChange: setFilter,
			onMarkAllRead: () => void markAllRead(),
			onRowActivate: handleRowActivate,
			onTasteChallengeAccept: handleTasteChallengeAccept,
			onTasteChallengeDecline: handleTasteChallengeDecline,
			onRowMarkRead: (row) => void markOneRead(row),
			onBeforeSheetOpen: close,
			onSignIn: () => {
				close();
				router.push("/sign-in");
			},
		},
	};
}
