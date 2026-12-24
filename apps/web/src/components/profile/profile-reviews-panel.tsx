"use client";

import { cn } from "@still/ui/lib/utils";
import { Film, Heart, MessageCircle } from "lucide-react";
import Image from "next/image";

import { ProfileSocialEmpty } from "@/components/profile/profile-social-empty";
import {
	type ReviewPreview,
	useReviewDetail,
} from "@/components/review/review-detail-sheet";
import { ReviewSpoilerPreview } from "@/components/review/review-spoiler-preview";
import { VisibilityChip } from "@/components/review/visibility-chip";
import { bodyWithMentionLabels } from "@/lib/content-mentions";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { formatDistanceToNowStrict } from "@/lib/format";
import { igdbPosterDisplayUrl } from "@/lib/igdb-image-url";
import { formatStoredLogRatingDisplay } from "@/lib/log-rating";
import { profilePosterUrlFromPath } from "@/lib/profile-filmography-map";
import {
	isTmdbCdnUrl,
	tmdbCorsSrc,
	tmdbCrossOrigin,
} from "@/lib/tmdb-poster-url";

export type ProfileReviewRow = {
	review: ReviewPreview & {
		userId: string;
		movieId: number;
		visibility?: "public" | "followers" | "friends" | "private";
	};
	movie: { tmdbId: number; title: string; posterPath: string | null } | null;
	/** Game reviews (profile **Games** category). */
	game?: { igdbId: number; title: string; coverUrl: string | null } | null;
};

/** One-line title slot + four-line body preview — keeps grid tiles equal height. */
const PROFILE_REVIEW_TILE_TITLE_SLOT_CLASSNAME =
	"mt-2.5 block min-h-[1.375rem] shrink-0 line-clamp-1 font-medium text-base text-foreground leading-snug tracking-tight [@media(hover:hover)]:group-hover:text-desert-orange";
const PROFILE_REVIEW_TILE_BODY_SLOT_CLASSNAME =
	"mt-2 min-h-[5.6875rem] shrink-0 line-clamp-4 font-editorial text-foreground/85 text-sm leading-relaxed";

const reviewTileClassName = cn(
	"flex h-full w-full min-w-0 items-stretch gap-4 overflow-hidden rounded-[1.75rem] bg-background p-4 text-left transition-[transform,colors] duration-200 ease-out active:scale-[0.98] motion-reduce:transition-none sm:gap-5 sm:p-5",
	DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
);

function ProfileReviewPoster({
	title,
	posterPath,
	coverUrl,
}: {
	title: string;
	posterPath: string | null;
	/** IGDB cover — used instead of a TMDb path for game reviews. */
	coverUrl?: string | null;
}) {
	const src = coverUrl
		? igdbPosterDisplayUrl(coverUrl)
		: profilePosterUrlFromPath(posterPath);

	return (
		<aside
			className="relative w-[5.25rem] shrink-0 self-stretch sm:w-[6.5rem]"
			aria-hidden
		>
			<div className="relative size-full min-h-[9.5rem] overflow-hidden rounded-2xl bg-background">
				{src ? (
					<Image
						src={tmdbCorsSrc(src)}
						alt=""
						fill
						sizes="(max-width: 640px) 88px, 104px"
						className="object-cover"
						unoptimized={isTmdbCdnUrl(src)}
						crossOrigin={tmdbCrossOrigin(src)}
					/>
				) : (
					<div className="grid size-full place-items-center bg-muted/25 p-2">
						<Film className="size-5 text-muted-foreground" strokeWidth={1.5} />
					</div>
				)}
			</div>
			<span className="sr-only">{title}</span>
		</aside>
	);
}

export function ProfileReviewTile({
	row,
	isMe,
}: {
	row: ProfileReviewRow;
	isMe: boolean;
}) {
	const openReviewDetail = useReviewDetail((s) => s.open);
	const { review, movie } = row;
	const listing = movie
		? { title: movie.title, posterPath: movie.posterPath, coverUrl: null }
		: row.game
			? { title: row.game.title, posterPath: null, coverUrl: row.game.coverUrl }
			: null;

	return (
		<button
			type="button"
			className={cn(reviewTileClassName, "group")}
			aria-haspopup="dialog"
			aria-label={review.title ? `Read review: ${review.title}` : "Read review"}
			onClick={() =>
				openReviewDetail({
					reviewId: review.id,
					preview: {
						id: review.id,
						userId: review.userId,
						title: review.title,
						body: review.body,
						rating: review.rating,
						likesCount: review.likesCount,
						commentsCount: review.commentsCount,
						publishedAt: review.publishedAt,
						containsSpoilers: review.containsSpoilers,
					},
				})
			}
		>
			{listing ? (
				<ProfileReviewPoster
					title={listing.title}
					posterPath={listing.posterPath}
					coverUrl={listing.coverUrl}
				/>
			) : null}

			<span className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
				<span className="flex shrink-0 items-start justify-between gap-3">
					<span className="min-w-0 text-muted-foreground text-xs leading-snug">
						<span className="tabular-nums">
							{formatDistanceToNowStrict(new Date(review.publishedAt))} ago
						</span>
						{listing ? (
							<>
								<span aria-hidden className="text-muted-foreground/50">
									{" "}
									·{" "}
								</span>
								<span className="font-medium text-foreground/90">
									{listing.title}
								</span>
							</>
						) : null}
					</span>
					{review.rating != null ? (
						<span className="shrink-0 font-medium text-foreground text-xs tabular-nums">
							{formatStoredLogRatingDisplay(review.rating)}
							<span className="text-muted-foreground">/10</span>
						</span>
					) : null}
				</span>

				<ReviewSpoilerPreview
					containsSpoilers={review.containsSpoilers ?? false}
					movieId={review.movieId}
					reviewUserId={review.userId}
					align="start"
					nestedInInteractive
					className="flex min-h-0 flex-1 flex-col"
				>
					<span
						className={cn(
							PROFILE_REVIEW_TILE_TITLE_SLOT_CLASSNAME,
							!review.title && "invisible",
						)}
					>
						{review.title ?? "\u00a0"}
					</span>

					<span className={PROFILE_REVIEW_TILE_BODY_SLOT_CLASSNAME}>
						{bodyWithMentionLabels(review.body)}
					</span>
				</ReviewSpoilerPreview>

				<span className="mt-auto flex shrink-0 items-center gap-4 pt-4 text-muted-foreground text-xs tabular-nums">
					<span className="inline-flex items-center gap-1.5">
						<Heart className="size-3.5 opacity-70" aria-hidden />
						{review.likesCount}
					</span>
					<span className="inline-flex items-center gap-1.5">
						<MessageCircle className="size-3.5 opacity-70" aria-hidden />
						{review.commentsCount}
					</span>
					{isMe && review.visibility && review.visibility !== "public" ? (
						<VisibilityChip visibility={review.visibility} />
					) : null}
				</span>
			</span>
		</button>
	);
}

/**
 * Patron reviews tab — two-up grid on `bg-card`, poster + meta, opens review reader sheet.
 */
export function ProfileReviewsPanel({
	rows,
	isMe = false,
}: {
	rows: ProfileReviewRow[];
	isMe?: boolean;
}) {
	if (!rows.length) {
		return (
			<ProfileSocialEmpty
				icon={MessageCircle}
				title="No reviews yet"
				body="Published write-ups show up here with ratings, reactions, and the film they are about."
			/>
		);
	}

	return (
		<ul className="grid w-full gap-4 md:grid-cols-2">
			{rows.map((row) => (
				<li key={row.review.id} className="min-h-0 min-w-0">
					<ProfileReviewTile row={row} isMe={isMe} />
				</li>
			))}
		</ul>
	);
}
