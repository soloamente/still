"use client";

import { MsgGlyph18 } from "@still/ui/icons/nucleo-ui/MsgGlyph18";
import { cn } from "@still/ui/lib/utils";
import Link from "next/link";

import { FeedPersonAvatar } from "@/components/feed/feed-person-avatar";
import { CommunityCover } from "@/components/home/community-cover";
import { CommunityReviewLikeButton } from "@/components/home/community-review-like-button";
import { ReviewVoiceAttachment } from "@/components/review/review-audio-player";
import { BodyWithMentions } from "@/components/review/review-body-with-mentions";
import {
	useReviewDetail,
	useReviewEngagementCounts,
} from "@/components/review/review-detail-sheet";
import { ReviewSpoilerPreview } from "@/components/review/review-spoiler-preview";
import { formatTimeAgoLabel } from "@/lib/format";
import type { HomeCommunityReviewRow } from "@/lib/home-community-core-fetch";
import { formatStoredLogRatingDisplay } from "@/lib/log-rating";
import { shouldShowReviewBody } from "@/lib/review-audio-fields";
import { useSearchDialogPeoplePortraitScrimColor } from "@/lib/use-search-dialog-people-portrait-scrim-color";

/**
 * `lead` is the wide opening card, `wall` a grid tile, `row` the same review
 * laid on its side for the Activity timeline.
 */
export type CommunityReviewCardLayout = "lead" | "wall" | "row";

/** Art fades into the card: downwards when stacked, sideways when beside the copy. */
const ART_LAYOUT_CLASS: Record<CommunityReviewCardLayout, string> = {
	lead: "min-h-56 [mask-image:linear-gradient(to_bottom,black_45%,transparent)] md:absolute md:inset-y-0 md:right-0 md:w-[62%] md:[mask-image:linear-gradient(to_left,black_45%,transparent)]",
	wall: "min-h-44 flex-1 [mask-image:linear-gradient(to_bottom,black_45%,transparent)]",
	row: "min-h-40 [mask-image:linear-gradient(to_bottom,black_45%,transparent)] sm:absolute sm:inset-y-0 sm:right-0 sm:w-[46%] sm:[mask-image:linear-gradient(to_left,black_40%,transparent)]",
};

const ART_SIZES: Record<CommunityReviewCardLayout, string> = {
	lead: "(min-width: 768px) 700px, 100vw",
	wall: "(min-width: 1024px) 380px, (min-width: 640px) 50vw, 100vw",
	row: "(min-width: 640px) 380px, 100vw",
};

const COPY_LAYOUT_CLASS: Record<CommunityReviewCardLayout, string> = {
	lead: "md:min-h-[26rem] md:w-1/2 md:justify-end md:p-9",
	wall: "",
	row: "sm:w-[60%]",
};

export function CommunityReviewCard({
	review,
	layout,
	priority = false,
}: {
	review: HomeCommunityReviewRow;
	layout: CommunityReviewCardLayout;
	priority?: boolean;
}) {
	const openReview = useReviewDetail((s) => s.open);
	const { likesCount, commentsCount } = useReviewEngagementCounts(
		review.id,
		review,
	);
	const { author, listing } = review;
	const art = listing?.stillUrl ?? listing?.posterUrl ?? null;
	const tint = useSearchDialogPeoplePortraitScrimColor(
		listing?.posterUrl ?? null,
	);
	const name = author.profile?.displayName ?? author.user?.name ?? "Member";
	const handle = author.profile?.handle ?? review.userId;
	const movieId = listing?.kind === "movie" ? listing.id : undefined;
	const isLead = layout === "lead";

	return (
		<article
			className="group/review relative flex h-full min-w-0 flex-col overflow-hidden rounded-[1.75rem] bg-background transition-transform duration-200 ease-out has-[>button:active]:scale-[0.99] motion-reduce:transition-none motion-reduce:has-[>button:active]:scale-100"
			style={
				tint
					? {
							backgroundColor: `color-mix(in oklab, ${tint} 32%, var(--background))`,
						}
					: undefined
			}
		>
			{art ? (
				<div
					aria-hidden
					className={cn("relative overflow-hidden", ART_LAYOUT_CLASS[layout])}
				>
					<CommunityCover
						src={art}
						sizes={ART_SIZES[layout]}
						priority={priority}
						className="transition-transform duration-500 ease-out motion-reduce:transition-none [@media(hover:hover)]:group-hover/review:scale-[1.03]"
					/>
				</div>
			) : null}

			<div
				className={cn(
					"relative flex flex-col gap-4 p-5",
					!art && "flex-1 justify-between",
					COPY_LAYOUT_CLASS[layout],
				)}
			>
				<div className="flex flex-col gap-3">
					<div
						className={cn(
							"flex items-end",
							isLead ? "gap-5" : "justify-between gap-4",
						)}
					>
						{listing ? (
							<Link
								href={listing.href}
								className={cn(
									"relative z-20 min-w-0 text-balance rounded-sm font-semibold text-foreground leading-tight tracking-tight",
									"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/45 [@media(hover:hover)]:hover:text-foreground/80",
									isLead ? "text-3xl sm:text-4xl" : "text-xl",
								)}
							>
								{listing.title}
							</Link>
						) : (
							<span />
						)}
						{review.rating != null ? (
							<span
								className={cn(
									"shrink-0 font-semibold text-foreground tabular-nums leading-none tracking-tight",
									isLead ? "text-5xl sm:text-6xl" : "text-3xl",
								)}
							>
								<span className="sr-only">Rated </span>
								{formatStoredLogRatingDisplay(review.rating)}
							</span>
						) : null}
					</div>

					<ReviewSpoilerPreview
						containsSpoilers={review.containsSpoilers}
						// The watched check costs a request, so only spoilers ask for it.
						movieId={review.containsSpoilers ? movieId : undefined}
						reviewUserId={review.userId}
						className="relative z-20"
					>
						{review.title ? (
							<p
								className={cn(
									"text-balance font-medium text-foreground leading-snug",
									isLead ? "text-lg" : "text-base",
								)}
							>
								{review.title}
							</p>
						) : null}
						{shouldShowReviewBody(review) ? (
							<div
								className={cn(
									"text-pretty text-foreground/80 leading-relaxed [&_a]:relative [&_a]:z-20",
									isLead
										? "line-clamp-5 text-base sm:text-lg"
										: "text-[0.9375rem]",
									layout === "wall" && (art ? "line-clamp-4" : "line-clamp-10"),
									layout === "row" && "line-clamp-3",
								)}
							>
								<BodyWithMentions body={review.body} />
							</div>
						) : null}
						<ReviewVoiceAttachment
							audioUrl={review.audioUrl}
							audioDurationMs={review.audioDurationMs}
							stopPropagation
						/>
					</ReviewSpoilerPreview>
				</div>

				<div className="flex min-w-0 items-center gap-2.5">
					<FeedPersonAvatar person={author} size="sm" className="z-20" />
					<div className={cn("min-w-0 leading-snug", !isLead && "flex-1")}>
						<Link
							href={`/profile/${handle}`}
							className="relative z-20 block w-fit max-w-full truncate rounded-sm font-medium text-foreground text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/45 [@media(hover:hover)]:hover:text-foreground/80"
						>
							{name}
						</Link>
						<time
							dateTime={review.publishedAt}
							className="block truncate text-foreground/60 text-xs tabular-nums"
						>
							{formatTimeAgoLabel(review.publishedAt)}
						</time>
					</div>
					<div
						className={cn(
							"flex shrink-0 items-center",
							isLead ? "ml-3" : "-mr-2",
						)}
					>
						<CommunityReviewLikeButton review={review} />
						<span className="inline-flex min-h-11 items-center gap-1.5 px-2.5 font-medium text-foreground/60 text-sm tabular-nums">
							<MsgGlyph18 className="size-4 opacity-80" aria-hidden />
							{commentsCount}
							<span className="sr-only">
								{commentsCount === 1 ? "comment" : "comments"}
							</span>
						</span>
					</div>
				</div>
			</div>

			{/* Covers the card; the title, names and like sit above it. */}
			<button
				type="button"
				aria-haspopup="dialog"
				aria-label={`Read ${name}'s review${listing ? ` of ${listing.title}` : ""}`}
				onClick={() =>
					openReview({
						reviewId: review.id,
						movieId,
						preview: { ...review, likesCount, commentsCount, author: null },
					})
				}
				className="absolute inset-0 z-10 cursor-pointer rounded-[inherit] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/45 focus-visible:ring-inset"
			/>
		</article>
	);
}
