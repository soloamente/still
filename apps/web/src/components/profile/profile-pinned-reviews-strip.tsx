"use client";

import { cn } from "@still/ui/lib/utils";

import { ProfilePinnedReviewCard } from "@/components/profile/profile-pinned-review-card";
import type { ProfileReviewRow } from "@/components/profile/profile-reviews-panel";
import { igdbPosterDisplayUrl } from "@/lib/igdb-image-url";
import { profilePosterUrlFromPath } from "@/lib/profile-filmography-map";

function normalizePublishedAt(value: unknown): string {
	if (typeof value === "string") return value;
	if (value instanceof Date && !Number.isNaN(value.getTime())) {
		return value.toISOString();
	}
	return new Date().toISOString();
}

function toPinnedReviewProps(row: ProfileReviewRow) {
	const { review, movie, game } = row;
	return {
		id: review.id,
		userId: review.userId,
		title: review.title,
		body: review.body,
		rating: review.rating,
		likesCount: review.likesCount,
		commentsCount: review.commentsCount,
		publishedAt: normalizePublishedAt(review.publishedAt),
		containsSpoilers: review.containsSpoilers ?? false,
		movieId: review.movieId,
		audioUrl: review.audioUrl ?? null,
		audioDurationMs: review.audioDurationMs ?? null,
		listing: movie
			? {
					title: movie.title,
					posterUrl: profilePosterUrlFromPath(movie.posterPath),
					href: `/movies/${movie.tmdbId}`,
					listingKind: "movie" as const,
				}
			: game
				? {
						title: game.title,
						posterUrl: game.coverUrl
							? igdbPosterDisplayUrl(game.coverUrl)
							: null,
						href: `/games/${game.igdbId}`,
					}
				: undefined,
	};
}

/**
 * Up to three patron-chosen reviews under the profile identity block (ST.3).
 */
export function ProfilePinnedReviewsStrip({
	rows,
	className,
}: {
	rows: ProfileReviewRow[];
	className?: string;
}) {
	if (rows.length === 0) return null;

	return (
		<section
			className={cn("mx-auto mt-5 w-full max-w-lg text-left", className)}
			aria-label="Signature reviews"
		>
			<p className="mb-2 text-center font-medium text-[10px] text-muted-foreground uppercase tracking-[0.12em]">
				Signature reviews
			</p>
			{/* Stack full-width cards — max three rows, no horizontal clip */}
			<ul className="flex flex-col gap-2">
				{rows.map((row) => (
					<li key={row.review.id}>
						<ProfilePinnedReviewCard review={toPinnedReviewProps(row)} />
					</li>
				))}
			</ul>
		</section>
	);
}
