"use client";

import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import {
	type NotificationPreviewRow,
	NotificationRow,
	notificationPrimaryActionClassName,
	notificationSecondaryActionClassName,
} from "@/components/notifications/notification-row";
import { notificationPayloadHref } from "@/lib/notification-href";

/**
 * Taste challenge inbox row — answered with its buttons while unread; once
 * answered, tapping it opens the comparison.
 */
export function NotificationTasteChallengeRow({
	row,
	onAccept,
	onDecline,
}: {
	row: NotificationPreviewRow;
	onAccept: (row: NotificationPreviewRow) => void;
	onDecline: (row: NotificationPreviewRow) => void;
}) {
	const isWaiting = !row.readAt;
	const canReopen = !isWaiting && Boolean(notificationPayloadHref(row.payload));

	return (
		<NotificationRow
			row={row}
			onOpen={canReopen ? onAccept : undefined}
			actions={
				isWaiting ? (
					<fieldset className="m-0 flex min-w-0 gap-1 border-0 p-0">
						<legend className="sr-only">Taste challenge response</legend>
						<DetailMotionButton
							type="button"
							className={notificationPrimaryActionClassName}
							onClick={() => onAccept(row)}
						>
							Compare tastes
						</DetailMotionButton>
						<DetailMotionButton
							type="button"
							className={notificationSecondaryActionClassName}
							onClick={() => onDecline(row)}
						>
							Not now
						</DetailMotionButton>
					</fieldset>
				) : null
			}
		/>
	);
}
