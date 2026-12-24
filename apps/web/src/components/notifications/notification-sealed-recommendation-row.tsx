"use client";

import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import {
	type NotificationPreviewRow,
	NotificationRow,
	notificationPrimaryActionClassName,
	notificationSecondaryActionClassName,
} from "@/components/notifications/notification-row";
import { openSealedRecommendation } from "@/components/recommend/sealed-recommendation-dialog";
import { WaxSeal } from "@/components/ui/wax-seal";
import type { SealedRecommendationTarget } from "@/lib/title-recommendation";

/** A recommendation nobody has opened yet: who sent it, and their seal. */
export function NotificationSealedRecommendationRow({
	row,
	target,
	onOpened,
	onBeforeOpen,
	onRecommendBack,
}: {
	row: NotificationPreviewRow;
	target: SealedRecommendationTarget;
	onOpened: () => void;
	/** The inbox closes first, so the envelope has the screen. */
	onBeforeOpen?: () => void;
	onRecommendBack: () => void;
}) {
	function open() {
		onBeforeOpen?.();
		openSealedRecommendation({
			recommendationId: target.recommendationId,
			fromName: target.fromName,
			onOpened,
		});
	}
	return (
		<NotificationRow
			actions={
				<fieldset className="m-0 flex min-w-0 gap-1 border-0 p-0">
					<legend className="sr-only">Recommendation actions</legend>
					<DetailMotionButton
						className={notificationPrimaryActionClassName}
						onClick={open}
						type="button"
					>
						Open
					</DetailMotionButton>
					<DetailMotionButton
						className={notificationSecondaryActionClassName}
						onClick={onRecommendBack}
						type="button"
					>
						Recommend back
					</DetailMotionButton>
				</fieldset>
			}
			onOpen={open}
			row={row}
			trailing={<WaxSeal name={target.fromName} size={52} />}
		/>
	);
}
