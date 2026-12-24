"use client";

import { useEffect, useRef } from "react";

import { DetailVaulSheet } from "@/components/movie/detail-vaul-sheet";
import { NotificationsDropdownPanel } from "@/components/notifications/notifications-dropdown-panel";
import { useNotificationsPanel } from "@/components/notifications/use-notifications-panel";

type Props = {
	open: boolean;
	onClose: () => void;
};

/** Phone notifications: the bell popup's panel in a bottom drawer, from the Inbox tab. */
export function MobileInboxSheet({ open, onClose }: Props) {
	const { panelProps, refresh, unreadCount } = useNotificationsPanel(onClose);
	const refreshRef = useRef(refresh);
	useEffect(() => {
		refreshRef.current = refresh;
	});
	useEffect(() => {
		if (open) refreshRef.current();
	}, [open]);

	return (
		<DetailVaulSheet
			open={open}
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			appStack
			title="Notifications"
			description="Recommendations, replies, likes, follows, and badges"
		>
			<div className="flex min-h-0 flex-1 flex-col px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
				<NotificationsDropdownPanel
					{...panelProps}
					authenticated
					hasUnread={unreadCount > 0}
					layout="drawer"
				/>
			</div>
		</DetailVaulSheet>
	);
}
