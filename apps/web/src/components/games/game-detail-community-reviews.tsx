"use client";

import { Button } from "@still/ui/components/button";
import { cn } from "@still/ui/lib/utils";
import { Loader2, PenLine } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import type { MoviePageReview } from "@/components/movie/movie-detail-explore-tabs";
import { MovieDetailReviewsCarousel } from "@/components/movie/movie-detail-reviews-carousel";
import { useReviewComposer } from "@/components/review/review-composer";
import { authClient } from "@/lib/auth-client";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { stillApiOrigin } from "@/lib/still-api-origin";

export function GameDetailCommunityReviews({
	gameId,
	gameTitle,
	coverUrl,
	averageRating,
}: {
	gameId: number;
	gameTitle: string;
	coverUrl?: string | null;
	averageRating?: number | null;
}) {
	const [reviews, setReviews] = useState<MoviePageReview[]>([]);
	const [loading, setLoading] = useState(true);
	const openReviewComposer = useReviewComposer((s) => s.open);
	const { data: session } = authClient.useSession();
	const signedIn = Boolean(session?.user);
	const [steamBusy, setSteamBusy] = useState(false);

	const loadReviews = useCallback(async () => {
		setLoading(true);
		try {
			const res = await fetch(
				`${stillApiOrigin()}/api/games/${gameId}/reviews`,
				{
					credentials: "include",
					cache: "no-store",
				},
			);
			if (!res.ok) {
				setReviews([]);
				return;
			}
			const rows = (await res.json()) as MoviePageReview[];
			setReviews(
				rows.map((row) => ({
					...row,
					movieId: 0,
					publishedAt:
						typeof row.publishedAt === "string"
							? row.publishedAt
							: new Date(row.publishedAt as unknown as string).toISOString(),
				})),
			);
		} finally {
			setLoading(false);
		}
	}, [gameId]);

	useEffect(() => {
		void loadReviews();
	}, [loadReviews]);

	async function publishSteamReview() {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		setSteamBusy(true);
		try {
			const res = await fetch(
				`${stillApiOrigin()}/api/games/${gameId}/reviews/publish-steam`,
				{ method: "POST", credentials: "include" },
			);
			const data = (await res.json().catch(() => null)) as {
				note?: string | null;
				inserted?: boolean;
			} | null;
			if (!res.ok) {
				const note =
					data && typeof data === "object" && "note" in data
						? data.note
						: "Steam review was not brought over";
				toast.message(note ?? "Steam review was not brought over");
				return;
			}
			const inserted = data?.inserted === true;
			const note =
				data && typeof data === "object" && typeof data.note === "string"
					? data.note
					: null;
			if (inserted) {
				toast.success("Steam review published");
				await loadReviews();
				return;
			}
			if (note) {
				toast.message(note);
			}
		} catch {
			toast.error("Could not publish Steam review");
		} finally {
			setSteamBusy(false);
		}
	}

	if (loading) {
		return (
			<div className="flex justify-center py-12 text-muted-foreground">
				<Loader2 className="size-6 animate-spin" aria-hidden />
				<span className="sr-only">Loading reviews</span>
			</div>
		);
	}

	return (
		<div className="flex flex-col gap-6">
			<div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
				<DetailMotionButton
					type="button"
					className={cn(
						"inline-flex items-center justify-center rounded-full bg-card px-5 py-2.5 font-medium text-foreground text-sm",
						DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
					)}
					onClick={() => {
						if (!signedIn) {
							openGuestAccountDialog();
							return;
						}
						openReviewComposer({
							gameId,
							movieTitle: gameTitle,
							posterUrl: coverUrl ?? null,
							averageRating: averageRating ?? null,
							onSuccess: () => {
								void loadReviews();
							},
						});
					}}
				>
					<PenLine className="mr-2 size-4" aria-hidden />
					Write a review
				</DetailMotionButton>
				<Button
					type="button"
					variant="secondary"
					size="pill"
					disabled={steamBusy}
					onClick={() => void publishSteamReview()}
				>
					Publish my Steam review
				</Button>
			</div>
			<MovieDetailReviewsCarousel
				movieTitle={gameTitle}
				averageRating={averageRating}
				reviews={reviews}
			/>
		</div>
	);
}
