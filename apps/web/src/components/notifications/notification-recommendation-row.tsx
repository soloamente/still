"use client";

import { Check } from "lucide-react";
import { useState } from "react";

import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import {
	type NotificationPreviewRow,
	NotificationRow,
	notificationPrimaryActionClassName,
	notificationSecondaryActionClassName,
} from "@/components/notifications/notification-row";
import { NotificationSealedRecommendationRow } from "@/components/notifications/notification-sealed-recommendation-row";
import { useNotificationsInbox } from "@/components/notifications/notifications-inbox-provider";
import { openRecommendBackSheet } from "@/components/recommend/recommend-back-sheet-root";
import { postRecommendationAction } from "@/lib/still-api-fetch";
import {
	parseRecommendationNotificationPayload,
	parseSealedRecommendationPayload,
} from "@/lib/title-recommendation";

type AcceptState = "idle" | "saving" | "done" | "error";

const doneClassName =
	"inline-flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 font-medium text-foreground text-sm";

/**
 * `recommendation.received` inbox row — tap opens the title; explicit
 * **Add to watchlist** / **Recommend back** actions below.
 * Sensitive sends arrive pre-scrubbed (no poster / title in the payload).
 */
export function NotificationRecommendationRow({
	row,
	onOpen,
	onMarkRead,
	onBeforeSheetOpen,
}: {
	row: NotificationPreviewRow;
	/** Mark read + navigate to the title (host owns routing / menu close). */
	onOpen: (row: NotificationPreviewRow) => void;
	onMarkRead: (row: NotificationPreviewRow) => void;
	/** Dropdown hosts close their menu before the sheet takes focus. */
	onBeforeSheetOpen?: () => void;
}) {
	const { refresh } = useNotificationsInbox();
	const sealed = parseSealedRecommendationPayload(row.payload);
	const target = parseRecommendationNotificationPayload(row.payload);
	const sender = sealed ?? target;
	const [acceptState, setAcceptState] = useState<AcceptState>("idle");
	const [sentBack, setSentBack] = useState(false);

	async function handleAccept() {
		if (!target || acceptState === "saving" || acceptState === "done") return;
		setAcceptState("saving");
		onMarkRead(row);
		const res = await postRecommendationAction(
			target.recommendationId,
			"accept",
		);
		setAcceptState(res.ok ? "done" : "error");
	}

	function handleRecommendBack() {
		if (!sender) return;
		onMarkRead(row);
		onBeforeSheetOpen?.();
		openRecommendBackSheet(
			{
				recipientUserId: sender.fromUserId,
				recipientName: sender.fromName,
				answerToRecommendationId: sender.recommendationId,
			},
			() => setSentBack(true),
		);
	}

	function handleOpen() {
		if (target) {
			// Funnel timestamp only — navigation never waits on it.
			void postRecommendationAction(target.recommendationId, "open");
		}
		onOpen(row);
	}

	if (sealed) {
		return (
			<NotificationSealedRecommendationRow
				row={row}
				target={sealed}
				onBeforeOpen={onBeforeSheetOpen}
				onOpened={() => {
					onMarkRead(row);
					void refresh();
				}}
				onRecommendBack={handleRecommendBack}
			/>
		);
	}

	return (
		<NotificationRow
			row={row}
			onOpen={handleOpen}
			actions={
				target ? (
					<>
						<fieldset className="m-0 flex min-w-0 gap-1 border-0 p-0">
							<legend className="sr-only">Recommendation actions</legend>
							{acceptState === "done" ? (
								<span className={doneClassName}>
									<Check className="size-4" aria-hidden />
									On your watchlist
								</span>
							) : (
								<DetailMotionButton
									type="button"
									className={notificationPrimaryActionClassName}
									onClick={() => void handleAccept()}
									disabled={acceptState === "saving"}
								>
									{acceptState === "saving" ? "Adding…" : "Add to watchlist"}
								</DetailMotionButton>
							)}
							{sentBack ? (
								<span className={doneClassName}>
									<Check className="size-4" aria-hidden />
									Sent back
								</span>
							) : (
								<DetailMotionButton
									type="button"
									className={notificationSecondaryActionClassName}
									onClick={handleRecommendBack}
								>
									Recommend back
								</DetailMotionButton>
							)}
						</fieldset>
						<p
							className="mt-2 text-destructive text-xs empty:hidden"
							role="status"
						>
							{acceptState === "error"
								? "Couldn’t add to your watchlist. Try again."
								: null}
						</p>
					</>
				) : null
			}
		/>
	);
}
