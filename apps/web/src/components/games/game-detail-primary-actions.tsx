"use client";

import { TooltipProvider } from "@still/ui/components/tooltip";
import IconPen2Fill from "@still/ui/icons/pen-2-fill";
import { cn } from "@still/ui/lib/utils";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useMemo, useState } from "react";

import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import {
	ListingDetailTrailerCircleButton,
	type TrailerVideo,
} from "@/components/detail/listing-detail-trailer";
import {
	type GameViewerLog,
	useGameQuickLog,
} from "@/components/games/game-quick-log-sheet";
import { AddToListControl } from "@/components/list/add-to-list-control";
import { DetailIconTooltip } from "@/components/movie/detail-icon-tooltip";
import { DetailWatchlistButton } from "@/components/movie/detail-watchlist-button";
import { useReviewComposer } from "@/components/review/review-composer";
import { authClient } from "@/lib/auth-client";
import {
	DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
	DETAIL_MOTION_PRESSABLE_CLASS,
	useDetailActionMotion,
} from "@/lib/detail-action-motion";
import {
	isDirectGameTrailerUrl,
	youtubeVideoIdFromUrl,
} from "@/lib/game-trailer-url";
import { announceSavedFlight } from "@/lib/saved-flight";
import { stillApiOrigin } from "@/lib/still-api-origin";
import { toast } from "@/lib/toast";

/**
 * Hero action row — same circles and pill as a film page.
 * One log per patron, so the logged row is trailer, Add review, edit, and add to list.
 * Before a log, the trailing circle is the wishlist (the film page's watchlist slot).
 */
export function GameDetailPrimaryActions({
	gameId,
	title,
	coverUrl,
	platforms,
	averageRating,
	viewerLog,
	viewerWishlist = false,
	trailerUrl,
}: {
	gameId: number;
	title: string;
	coverUrl?: string | null;
	platforms: string[];
	averageRating?: number | null;
	viewerLog?: GameViewerLog | null;
	viewerWishlist?: boolean;
	trailerUrl?: string | null;
}) {
	const openReviewComposer = useReviewComposer((s) => s.open);
	const { data: session } = authClient.useSession();
	const signedIn = Boolean(session?.user);
	const openGameQuickLog = useGameQuickLog((s) => s.open);
	const hasLog = viewerLog != null;
	const motionProps = useDetailActionMotion();
	const [inWishlist, setInWishlist] = useState(viewerWishlist);
	const [wishlistBusy, setWishlistBusy] = useState(false);

	const youtubeId = youtubeVideoIdFromUrl(trailerUrl);
	const trailer = useMemo<TrailerVideo | null>(() => {
		if (youtubeId) return { kind: "site", site: "YouTube", key: youtubeId };
		return trailerUrl && isDirectGameTrailerUrl(trailerUrl)
			? { kind: "file", url: trailerUrl }
			: null;
	}, [trailerUrl, youtubeId]);

	const circle = cn(
		"inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-background text-foreground",
		"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
		"disabled:pointer-events-none disabled:opacity-40",
	);
	const primaryPill = cn(
		"inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-foreground px-4 py-3 font-semibold text-background text-sm sm:px-5 sm:text-base",
		"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
		"disabled:pointer-events-none disabled:opacity-45",
	);

	function openQuickLog(mode: "create" | "edit") {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		openGameQuickLog({
			gameId,
			title,
			coverUrl,
			platforms,
			averageRating,
			existingLog: mode === "edit" ? (viewerLog ?? null) : null,
		});
	}

	function openReview() {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		openReviewComposer({
			gameId,
			movieTitle: title,
			posterUrl: coverUrl ?? null,
			averageRating: averageRating ?? null,
			diaryLogId: viewerLog?.id,
			diaryRatingStored: viewerLog?.rating ?? null,
		});
	}

	async function toggleWishlist() {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		const next = !inWishlist;
		setWishlistBusy(true);
		setInWishlist(next);
		try {
			const res = await fetch(
				next
					? `${stillApiOrigin()}/api/game-wishlist`
					: `${stillApiOrigin()}/api/game-wishlist/${gameId}`,
				{
					method: next ? "POST" : "DELETE",
					credentials: "include",
					headers: next ? { "Content-Type": "application/json" } : undefined,
					body: next ? JSON.stringify({ gameId }) : undefined,
				},
			);
			if (!res.ok) throw new Error("wishlist failed");
			if (next) announceSavedFlight({ imageUrl: coverUrl });
		} catch {
			setInWishlist(!next);
			toast.failed(
				next ? "Couldn't save to wishlist" : "Couldn't update wishlist",
				() => toggleWishlist(),
			);
		} finally {
			setWishlistBusy(false);
		}
	}

	return (
		<TooltipProvider>
			<LayoutGroup id={`game-detail-actions-${gameId}`}>
				<motion.div
					layout
					className="flex w-full max-w-md origin-center items-center justify-center gap-2 sm:gap-3"
				>
					<AnimatePresence mode="popLayout" initial={false}>
						{trailer ? (
							<motion.div
								key="trailer-slot"
								layout
								initial={motionProps.presenceInitial}
								animate={motionProps.presenceAnimate}
								exit={motionProps.presenceExit}
								transition={motionProps.swapTransition}
							>
								<ListingDetailTrailerCircleButton
									title={title}
									circleClassName={circle}
									video={trailer}
									artworkUrl={coverUrl}
									layout
								/>
							</motion.div>
						) : null}
					</AnimatePresence>

					<AnimatePresence mode="popLayout" initial={false}>
						{hasLog ? (
							<motion.div
								key="review-action"
								layout
								initial={motionProps.presenceInitial}
								animate={motionProps.presenceAnimate}
								exit={motionProps.presenceExit}
								transition={motionProps.swapTransition}
							>
								<motion.button
									type="button"
									className={cn(primaryPill, DETAIL_MOTION_PRESSABLE_CLASS)}
									style={motionProps.style}
									layout
									data-primary-action
									whileHover={motionProps.hover}
									whileTap={motionProps.tap}
									transition={motionProps.buttonTransition}
									onClick={openReview}
								>
									Add review
								</motion.button>
							</motion.div>
						) : (
							<motion.button
								key="add-played"
								type="button"
								className={cn(primaryPill, DETAIL_MOTION_PRESSABLE_CLASS)}
								style={motionProps.style}
								layout
								data-primary-action
								whileHover={motionProps.hover}
								whileTap={motionProps.tap}
								transition={motionProps.buttonTransition}
								onClick={() => openQuickLog("create")}
								aria-label="Record that you played this game"
							>
								Add to Played
							</motion.button>
						)}
					</AnimatePresence>

					<AnimatePresence mode="popLayout" initial={false}>
						{hasLog ? (
							<motion.div
								key="edit-action"
								layout
								initial={motionProps.presenceInitial}
								animate={motionProps.presenceAnimate}
								exit={motionProps.presenceExit}
								transition={motionProps.swapTransition}
							>
								<DetailIconTooltip label="Edit log">
									<motion.button
										type="button"
										className={cn(circle, DETAIL_MOTION_PRESSABLE_CLASS)}
										style={motionProps.style}
										layout
										data-primary-action
										whileHover={motionProps.hover}
										whileTap={motionProps.tap}
										transition={motionProps.buttonTransition}
										onClick={() => openQuickLog("edit")}
										aria-label="Edit your log"
									>
										<IconPen2Fill
											size="22px"
											className="shrink-0 opacity-90"
											aria-hidden
										/>
									</motion.button>
								</DetailIconTooltip>
							</motion.div>
						) : null}
					</AnimatePresence>

					<AnimatePresence mode="popLayout" initial={false}>
						{hasLog ? (
							<motion.div
								key="add-to-list"
								layout
								initial={motionProps.presenceInitial}
								animate={motionProps.presenceAnimate}
								exit={motionProps.presenceExit}
								transition={motionProps.swapTransition}
							>
								<AddToListControl
									media={{
										listingKind: "game",
										gameId,
										title,
										posterUrl: coverUrl,
									}}
								/>
							</motion.div>
						) : (
							<motion.div
								key="wishlist-trailing"
								layout
								initial={motionProps.presenceInitial}
								animate={motionProps.presenceAnimate}
								exit={motionProps.presenceExit}
								transition={motionProps.swapTransition}
							>
								<DetailWatchlistButton
									inWatchlist={inWishlist}
									hydrated
									busy={wishlistBusy}
									onToggle={() => void toggleWishlist()}
									tooltip="Wishlist"
									emptyAria="Add to wishlist"
									savedAria="On your wishlist — remove"
								/>
							</motion.div>
						)}
					</AnimatePresence>
				</motion.div>
			</LayoutGroup>
		</TooltipProvider>
	);
}
