"use client";

import IconHeartFilled from "@still/ui/icons/heart-filled";
import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import { useEffect, useState } from "react";

import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { PatronPortraitAvatar } from "@/components/profile/patron-portrait-avatar";
import { HoverHint } from "@/components/ui/hover-hint";
import { formatStoredLogRatingDisplay } from "@/lib/log-rating";
import { stillApiOrigin } from "@/lib/still-api-origin";

type FriendPlay = {
	userId: string;
	handle: string;
	displayName: string;
	image: string | null;
	avatarIsAnimated: boolean;
	status: string | null;
	hours: number | null;
	rating: number | null;
	liked: boolean;
	playedAt: string;
	review: { id: string; excerpt: string; containsSpoilers: boolean } | null;
};

const STATUS_LABEL: Record<string, string> = {
	playing: "Playing",
	finished: "Finished",
	dropped: "Dropped",
};

function formatHours(hours: number): string {
	return `${hours.toLocaleString(undefined, { maximumFractionDigits: 1 })} h`;
}

function FriendCard({ entry }: { entry: FriendPlay }) {
	const [spoilerShown, setSpoilerShown] = useState(false);
	const score = formatStoredLogRatingDisplay(entry.rating);
	const status = entry.status ? STATUS_LABEL[entry.status] : null;
	const masked = Boolean(entry.review?.containsSpoilers) && !spoilerShown;
	const meta = [
		entry.hours != null ? formatHours(entry.hours) : null,
		score != null ? `★ ${score}` : null,
	].filter(Boolean);

	return (
		<li className="flex min-w-0 flex-col gap-4 rounded-3xl bg-background p-5 sm:p-6">
			<div className="flex items-center gap-3">
				<Link
					href={`/profile/${entry.handle}`}
					className="shrink-0 overflow-hidden rounded-full"
					aria-label={`${entry.displayName}'s profile`}
				>
					<PatronPortraitAvatar
						handle={entry.handle}
						avatarUrl={entry.image}
						name={entry.displayName}
						isAnimated={entry.avatarIsAnimated}
						width={44}
						height={44}
						className="size-11 rounded-full"
					/>
				</Link>
				<div className="min-w-0 flex-1">
					<Link
						href={`/profile/${entry.handle}`}
						className="block truncate font-semibold text-foreground text-sm [@media(hover:hover)]:hover:underline"
					>
						{entry.displayName}
					</Link>
					<p className="truncate text-muted-foreground text-xs">
						@{entry.handle}
					</p>
				</div>
				<div className="flex shrink-0 items-center gap-1.5">
					{entry.liked ? (
						<HoverHint label="Favorite">
							<span className="grid size-7 place-items-center rounded-full bg-card text-foreground">
								<IconHeartFilled size="13px" aria-hidden />
								<span className="sr-only">Favorite</span>
							</span>
						</HoverHint>
					) : null}
					{status ? (
						<span
							className={cn(
								"inline-flex h-7 items-center rounded-full px-3 font-semibold text-xs",
								entry.status === "finished"
									? "bg-foreground text-background"
									: "bg-card text-foreground",
							)}
						>
							{status}
						</span>
					) : null}
				</div>
			</div>

			{entry.review ? (
				<div className="relative">
					<p
						className={cn(
							"text-pretty text-foreground/90 text-sm leading-relaxed transition-[filter] duration-200",
							masked && "select-none blur-sm",
						)}
						aria-hidden={masked}
					>
						“{entry.review.excerpt}”
					</p>
					{masked ? (
						<button
							type="button"
							onClick={() => setSpoilerShown(true)}
							className="absolute inset-0 m-auto h-9 w-fit rounded-full bg-card px-4 font-medium text-foreground text-xs"
						>
							Contains spoilers · Show
						</button>
					) : null}
				</div>
			) : (
				<p className="text-muted-foreground text-sm">
					Logged it without a review.
				</p>
			)}

			{meta.length ? (
				<p className="mt-auto text-muted-foreground text-xs tabular-nums">
					{meta.join(" · ")}
				</p>
			) : null}
		</li>
	);
}

/**
 * "From people you follow" — who played it, how far they got, and what they
 * thought. Signed-out viewers and people with no follows see nothing.
 */
export function GameFriendsSection({ gameId }: { gameId: number }) {
	const [data, setData] = useState<{
		entries: FriendPlay[];
		total: number;
	} | null>(null);

	useEffect(() => {
		const controller = new AbortController();
		setData(null);
		fetch(`${stillApiOrigin()}/api/games/${gameId}/friends`, {
			credentials: "include",
			signal: controller.signal,
		})
			.then(async (res) => {
				if (!res.ok) return;
				setData((await res.json()) as { entries: FriendPlay[]; total: number });
			})
			.catch(() => {
				// Aborted on unmount, or offline — the section stays hidden.
			});
		return () => controller.abort();
	}, [gameId]);

	if (!data?.entries.length) return null;
	const finished = data.entries.filter((e) => e.status === "finished").length;
	const subtitle = `${data.total} ${data.total === 1 ? "has" : "have"} played it${
		finished ? ` · ${finished} finished` : ""
	}`;

	return (
		<MovieDetailBodySection title="From people you follow" subtitle={subtitle}>
			<ul
				className={cn(
					"mx-auto grid w-full max-w-5xl grid-cols-1 items-stretch gap-3 sm:grid-cols-2 sm:gap-4",
					data.entries.length >= 3 && "lg:grid-cols-3",
				)}
			>
				{data.entries.map((entry) => (
					<FriendCard key={entry.userId} entry={entry} />
				))}
			</ul>
		</MovieDetailBodySection>
	);
}
