"use client";

import { HeartGlyph18 } from "@still/ui/icons/nucleo-ui/HeartGlyph18";
import { cn } from "@still/ui/lib/utils";
import { motion, useReducedMotion } from "motion/react";
import { useRef } from "react";

import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import { useReviewDetail } from "@/components/review/review-detail-sheet";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import type { HomeCommunityReviewRow } from "@/lib/home-community-core-fetch";
import { toast } from "@/lib/toast";

/** Likes a review from its card. The count moves at once and settles on the server's. */
export function CommunityReviewLikeButton({
	review,
}: {
	review: HomeCommunityReviewRow;
}) {
	const reduceMotion = useReducedMotion();
	const { data: session } = authClient.useSession();
	const patch = useReviewDetail((s) => s.engagementByReviewId[review.id]);
	const setReviewEngagement = useReviewDetail((s) => s.setReviewEngagement);
	const busyRef = useRef(false);
	const liked = patch?.liked ?? review.viewerLiked;
	const likesCount = patch?.likesCount ?? review.likesCount;

	async function toggleLike() {
		if (!session?.user) {
			openGuestAccountDialog();
			return;
		}
		if (busyRef.current) return;
		busyRef.current = true;
		setReviewEngagement(review.id, {
			liked: !liked,
			likesCount: Math.max(0, likesCount + (liked ? -1 : 1)),
		});
		try {
			const { data, error } = await api.api
				.reviews({ id: review.id })
				.like.post({});
			if (error) throw error;
			const snapshot = data as {
				liked?: boolean;
				likesCount?: number;
				dislikesCount?: number;
			} | null;
			if (snapshot && typeof snapshot.likesCount === "number") {
				setReviewEngagement(review.id, {
					liked: snapshot.liked ?? !liked,
					likesCount: snapshot.likesCount,
					dislikesCount: snapshot.dislikesCount,
				});
			}
		} catch (error) {
			console.error("[community] review like failed", error);
			setReviewEngagement(review.id, { liked, likesCount });
			toast.failed("Couldn't update your like.", () => toggleLike());
		} finally {
			busyRef.current = false;
		}
	}

	return (
		<button
			type="button"
			aria-pressed={liked}
			aria-label={`Like this review, ${likesCount} ${likesCount === 1 ? "like" : "likes"}`}
			onClick={() => void toggleLike()}
			className={cn(
				"relative z-20 inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2.5 font-medium text-sm tabular-nums transition-colors duration-150 ease-out motion-reduce:transition-none",
				"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/45",
				liked
					? "text-foreground"
					: "text-foreground/60 [@media(hover:hover)]:hover:text-foreground",
			)}
		>
			<motion.span
				key={liked ? "liked" : "not-liked"}
				initial={reduceMotion || !patch ? false : { scale: 0.7 }}
				animate={{ scale: 1 }}
				transition={{ type: "spring", stiffness: 520, damping: 16 }}
				className="inline-flex"
				aria-hidden
			>
				<HeartGlyph18
					className={cn("size-4.5", liked ? "text-red-500" : "opacity-80")}
				/>
			</motion.span>
			{likesCount}
		</button>
	);
}
