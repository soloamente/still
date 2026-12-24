"use client";

import { TooltipProvider } from "@still/ui/components/tooltip";
import IconTrashXmarkFill from "@still/ui/icons/trash-xmark-fill";
import { cn } from "@still/ui/lib/utils";
import { Plus } from "lucide-react";
import { useState } from "react";

import { useGameQuickLog } from "@/components/games/game-quick-log-sheet";
import { DetailIconTooltip } from "@/components/movie/detail-icon-tooltip";
import {
	DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
	DETAIL_MOTION_PRESSABLE_CLASS,
} from "@/lib/detail-action-motion";
import type {
	GameForYouPick,
	GameHeroDetail,
	LoadState,
} from "@/lib/games-for-you-client";
import { announceSavedFlight } from "@/lib/saved-flight";
import { stillApiOrigin } from "@/lib/still-api-origin";
import { toast } from "@/lib/toast";

const FOCUS_RING_CLASS =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const ICON_CIRCLE_CLASS =
	"inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-background text-foreground sm:size-12 disabled:pointer-events-none disabled:opacity-50";

const PRIMARY_PILL_CLASS =
	"inline-flex min-h-11 items-center justify-center rounded-full bg-pure-white px-5 font-medium text-absolute-black text-sm transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50";

const SECONDARY_PILL_CLASS =
	"min-h-11 items-center justify-center rounded-full bg-background px-5 font-medium text-foreground text-sm transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none";

/**
 * Same row as the /home taste hero: + logs it as played, Add to wishlist,
 * Not interested. Each one hands the pick back so the hero moves on.
 */
export function GamesForYouHeroActions({
	pick,
	detail,
	onDone,
	onNotInterested,
}: {
	pick: GameForYouPick;
	detail: LoadState<GameHeroDetail>;
	/** The pick was played or saved: move to the next one. */
	onDone: (igdbId: number) => void;
	onNotInterested: (igdbId: number) => void;
}) {
	const openGameQuickLog = useGameQuickLog((s) => s.open);
	const [wishlistBusy, setWishlistBusy] = useState(false);
	// Actions need the game row the detail request saves on the server.
	const ready = detail.status === "ready";

	function openPlayed() {
		if (detail.status !== "ready") return;
		openGameQuickLog({
			gameId: pick.igdbId,
			title: pick.title,
			coverUrl: pick.coverUrl,
			platforms: detail.data.platforms,
			averageRating: detail.data.averageRating,
			onSuccess: () => onDone(pick.igdbId),
		});
	}

	async function addToWishlist() {
		setWishlistBusy(true);
		try {
			const res = await fetch(`${stillApiOrigin()}/api/game-wishlist`, {
				method: "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ gameId: pick.igdbId }),
			});
			if (!res.ok) throw new Error(`wishlist ${res.status}`);
			announceSavedFlight({ imageUrl: pick.coverUrl });
			toast.success("Saved to your wishlist", {
				art: { title: pick.title, posterUrl: pick.coverUrl },
				icon: "bookmark",
			});
			onDone(pick.igdbId);
		} catch {
			toast.failed("Couldn't save to wishlist", () => addToWishlist());
		} finally {
			setWishlistBusy(false);
		}
	}

	return (
		<TooltipProvider>
			<div className="flex flex-wrap items-center gap-2 pt-1">
				<DetailIconTooltip label="Add to played">
					<button
						type="button"
						aria-label="Add to played"
						disabled={!ready}
						onClick={openPlayed}
						className={cn(
							ICON_CIRCLE_CLASS,
							DETAIL_MOTION_PRESSABLE_CLASS,
							FOCUS_RING_CLASS,
						)}
					>
						<Plus
							className="size-4 shrink-0 stroke-[2.25] sm:size-5"
							aria-hidden
						/>
					</button>
				</DetailIconTooltip>
				<div className="flex items-center gap-1.5 sm:gap-2">
					<button
						type="button"
						disabled={!ready || wishlistBusy}
						onClick={() => void addToWishlist()}
						className={cn(PRIMARY_PILL_CLASS, FOCUS_RING_CLASS)}
					>
						Add to wishlist
					</button>
					<DetailIconTooltip label="Not interested">
						<button
							type="button"
							aria-label="Not interested"
							onClick={() => onNotInterested(pick.igdbId)}
							className={cn(
								ICON_CIRCLE_CLASS,
								"transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none sm:hidden",
								DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
								FOCUS_RING_CLASS,
							)}
						>
							<IconTrashXmarkFill
								className="size-4 shrink-0 sm:size-5"
								aria-hidden
							/>
						</button>
					</DetailIconTooltip>
					<button
						type="button"
						onClick={() => onNotInterested(pick.igdbId)}
						className={cn(
							"hidden sm:inline-flex",
							SECONDARY_PILL_CLASS,
							DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
							FOCUS_RING_CLASS,
						)}
					>
						Not interested
					</button>
				</div>
			</div>
		</TooltipProvider>
	);
}
