"use client";

import { Button } from "@still/ui/components/button";
import { HeartGlyph18 } from "@still/ui/icons/nucleo-ui/HeartGlyph18";
import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import type { ReactNode } from "react";

import {
	type FeedPerson,
	FeedPersonAvatar,
} from "@/components/feed/feed-person-avatar";
import { CommunityCover } from "@/components/home/community-cover";
import { CommunityReviewCard } from "@/components/home/community-review-card";
import { useQuickLog } from "@/components/log/quick-log-sheet";
import {
	type ActivityEntry,
	type ActivityLoggedTitle,
	activityLogsSummary,
	activityTitleDetail,
} from "@/lib/community-activity-days";
import { memberWrittenNote } from "@/lib/community-listing";
import {
	type FeedDivergencePatron,
	type FeedRatingDivergencePayload,
	isFeedRatingDivergencePayload,
} from "@/lib/feed-rating-divergence";
import { formatTimeAgoLabel } from "@/lib/format";
import { mapCommunityReviewRow } from "@/lib/home-community-core-fetch";
import { listPosterDisplayUrl } from "@/lib/list-cover-image";
import {
	formatLogRatingDisplay,
	formatStoredLogRatingDisplay,
} from "@/lib/log-rating";
import { tmdbPosterUrlFromPath } from "@/lib/tmdb-poster-url";

const TILE_CLASS = "relative rounded-[1.75rem] bg-background p-4 sm:p-5";
const LINK_FOCUS_CLASS =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/45";

/** Posters shown for one person's day before the rest become "+N". */
const MAX_DAY_POSTERS = 12;
const MAX_LIST_POSTERS = 6;

type LogsEntry = Extract<ActivityEntry, { type: "logs" }>;

type ListPayload = FeedPerson & {
	list: {
		id: string;
		title: string;
		description: string | null;
		itemsCount: number;
		coverPosterPaths?: (string | null)[];
		updatedAt: string;
	};
};

function personName(person: FeedPerson): string {
	return person.profile?.displayName ?? person.user?.name ?? "Someone";
}

function Byline({
	person,
	at,
	children,
}: {
	person: FeedPerson;
	at: string;
	/** What they did, after their name. */
	children: ReactNode;
}) {
	const handle = person.profile?.handle ?? person.user?.id ?? "user";
	return (
		<div className="flex min-w-0 items-center gap-3">
			<FeedPersonAvatar person={person} size="sm" className="z-20" />
			<p className="min-w-0 flex-1 text-pretty text-muted-foreground text-sm leading-snug">
				<Link
					href={`/profile/${handle}`}
					className={cn(
						"relative z-20 rounded-sm font-medium text-foreground [@media(hover:hover)]:hover:text-foreground/80",
						LINK_FOCUS_CLASS,
					)}
				>
					{personName(person)}
				</Link>{" "}
				{children}
			</p>
			<time
				dateTime={at}
				className="shrink-0 text-muted-foreground text-sm tabular-nums"
			>
				{formatTimeAgoLabel(at)}
			</time>
		</div>
	);
}

function TitlePoster({
	title,
	sizes,
	className,
}: {
	title: ActivityLoggedTitle;
	sizes: string;
	className?: string;
}) {
	const { listing } = title;
	return (
		<span
			className={cn(
				"relative block aspect-2/3 overflow-hidden rounded-xl bg-card",
				className,
			)}
		>
			{listing.posterUrl ? (
				<CommunityCover
					src={listing.posterUrl}
					alt={listing.title}
					sizes={sizes}
				/>
			) : (
				<span className="grid size-full place-items-center p-2 text-center text-muted-foreground text-xs">
					{listing.title}
				</span>
			)}
		</span>
	);
}

function Favorite() {
	return (
		<>
			<HeartGlyph18 className="size-4 shrink-0 text-red-500" aria-hidden />
			<span className="sr-only">Favorite</span>
		</>
	);
}

function LogNote({
	title,
	attributed = false,
}: {
	title: ActivityLoggedTitle;
	/** Names the title when several share the tile. */
	attributed?: boolean;
}) {
	const { log, listing } = title;
	const note = memberWrittenNote(log.note);
	if (!note || log.containsSpoilers) return null;
	return (
		<p className="line-clamp-3 text-pretty text-[0.9375rem] text-foreground/80 leading-relaxed">
			{note}
			{attributed ? (
				<span className="text-muted-foreground"> · {listing.title}</span>
			) : null}
		</p>
	);
}

function SingleLogTile({
	entry,
	title,
}: {
	entry: LogsEntry;
	title: ActivityLoggedTitle;
}) {
	const { listing, log } = title;
	const detail = activityTitleDetail(title);
	return (
		<article className={cn(TILE_CLASS, "flex flex-col gap-4")}>
			<Byline person={entry.person} at={entry.at}>
				{listing.kind === "game" ? "played" : "watched"}
			</Byline>
			<div className="flex min-w-0 items-center gap-4">
				<Link
					href={listing.href}
					className={cn(
						"flex min-w-0 flex-1 items-center gap-4 rounded-xl",
						LINK_FOCUS_CLASS,
					)}
				>
					<TitlePoster
						title={title}
						sizes="72px"
						className="w-16 shrink-0 sm:w-18"
					/>
					<span className="flex min-w-0 flex-col gap-1">
						<span className="line-clamp-2 text-balance font-semibold text-foreground text-lg leading-tight tracking-tight sm:text-xl">
							{listing.title}
						</span>
						{detail ? (
							<span className="text-muted-foreground text-sm">{detail}</span>
						) : null}
					</span>
				</Link>
				<span className="flex shrink-0 items-center gap-2 font-semibold text-3xl text-foreground tabular-nums tracking-tight">
					{log.liked ? <Favorite /> : null}
					{log.rating != null ? formatStoredLogRatingDisplay(log.rating) : null}
				</span>
			</div>
			<LogNote title={title} />
		</article>
	);
}

function DayLogsTile({ entry }: { entry: LogsEntry }) {
	const { titles } = entry;
	const overflows = titles.length > MAX_DAY_POSTERS;
	const shown = overflows ? titles.slice(0, MAX_DAY_POSTERS - 1) : titles;
	const handle = entry.person.profile?.handle;

	return (
		<article className={cn(TILE_CLASS, "flex flex-col gap-4")}>
			<Byline person={entry.person} at={entry.at}>
				{activityLogsSummary(titles)}
			</Byline>
			<ul className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-6 sm:gap-x-3">
				{shown.map((title) => {
					const detail = activityTitleDetail(title);
					return (
						<li key={title.listing.key} className="min-w-0">
							<Link
								href={title.listing.href}
								className={cn(
									"group/poster flex flex-col gap-2 rounded-xl",
									LINK_FOCUS_CLASS,
								)}
							>
								<TitlePoster
									title={title}
									sizes="(min-width: 640px) 110px, 28vw"
									className="w-full transition-transform duration-200 ease-out motion-reduce:transition-none [@media(hover:hover)]:group-hover/poster:-translate-y-1"
								/>
								<span className="flex min-h-5 min-w-0 items-center gap-1.5 px-0.5 font-medium text-foreground text-sm tabular-nums">
									{title.log.rating != null
										? formatStoredLogRatingDisplay(title.log.rating)
										: null}
									{title.log.liked ? <Favorite /> : null}
									{detail ? (
										<span className="truncate font-normal text-muted-foreground">
											{detail}
										</span>
									) : null}
								</span>
							</Link>
						</li>
					);
				})}
				{overflows && handle ? (
					<li>
						<Link
							href={`/profile/${handle}`}
							className={cn(
								"grid aspect-2/3 place-items-center rounded-xl bg-card font-semibold text-foreground text-lg tabular-nums transition-colors duration-150 ease-out motion-reduce:transition-none [@media(hover:hover)]:hover:bg-foreground/10",
								LINK_FOCUS_CLASS,
							)}
						>
							+{titles.length - shown.length}
							<span className="sr-only"> more on their profile</span>
						</Link>
					</li>
				) : null}
			</ul>
			{titles.map((title) => (
				<LogNote key={title.listing.key} title={title} attributed />
			))}
		</article>
	);
}

function ListTile({ payload, at }: { payload: ListPayload; at: string }) {
	const { list } = payload;
	const posterUrls = (list.coverPosterPaths ?? []).flatMap((path) => {
		const url = listPosterDisplayUrl(list.id, path, list.updatedAt, "w342");
		return url ? [url] : [];
	});
	const posters = [...new Set(posterUrls)].slice(0, MAX_LIST_POSTERS);

	return (
		<article className={cn(TILE_CLASS, "group/list flex flex-col gap-4")}>
			<Byline person={payload} at={at}>
				updated a list
			</Byline>
			<div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div className="flex min-w-0 flex-col gap-1">
					{/* The link's `after` covers the tile. */}
					<Link
						href={`/lists/${list.id}`}
						className="text-balance font-semibold text-foreground text-xl leading-tight tracking-tight after:absolute after:inset-0 after:z-10 after:rounded-[1.75rem] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-foreground/45 sm:text-2xl"
					>
						{list.title}
					</Link>
					<p className="line-clamp-2 text-pretty text-muted-foreground text-sm leading-relaxed">
						{list.itemsCount} {list.itemsCount === 1 ? "title" : "titles"}
						{list.description ? ` · ${list.description}` : null}
					</p>
				</div>
				{posters.length > 0 ? (
					<div className="flex shrink-0 -space-x-5" aria-hidden>
						{posters.map((src, index) => (
							<div
								key={src}
								style={{ zIndex: posters.length - index }}
								className="relative aspect-2/3 w-16 overflow-hidden rounded-xl bg-card transition-transform duration-300 ease-out motion-reduce:transition-none sm:w-18 [@media(hover:hover)]:group-hover/list:-translate-y-1"
							>
								<CommunityCover src={src} sizes="72px" />
							</div>
						))}
					</div>
				) : null}
			</div>
		</article>
	);
}

function DivergencePatron({ patron }: { patron: FeedDivergencePatron }) {
	// Keeps portraits inside the track at 0 and 10.
	const position = Math.min(94, Math.max(6, patron.displayRating * 10));
	return (
		<li
			className="absolute top-0 flex -translate-x-1/2 flex-col items-center gap-1.5"
			style={{ left: `${position}%` }}
		>
			<FeedPersonAvatar person={patron} size="md" />
			<span className="font-semibold text-foreground text-lg tabular-nums leading-none">
				<span className="sr-only">{personName(patron)} rated it </span>
				{formatLogRatingDisplay(patron.displayRating)}
			</span>
		</li>
	);
}

/** Two people far apart on one title, placed where they scored it. */
function DivergenceTile({ payload }: { payload: FeedRatingDivergencePayload }) {
	const openQuickLog = useQuickLog((s) => s.open);
	const posterUrl = tmdbPosterUrlFromPath(payload.posterPath, "w342");
	const isShow = payload.mediaKind === "tv";
	const href = isShow ? `/tv/${payload.tvId}` : `/movies/${payload.movieId}`;

	return (
		<article className={cn(TILE_CLASS, "flex items-center gap-4 sm:gap-6")}>
			{posterUrl ? (
				<Link
					href={href}
					aria-label={payload.title}
					className={cn(
						"relative aspect-2/3 w-20 shrink-0 self-start overflow-hidden rounded-xl bg-card sm:w-28",
						LINK_FOCUS_CLASS,
					)}
				>
					<CommunityCover src={posterUrl} sizes="112px" />
				</Link>
			) : null}
			<div className="flex min-w-0 flex-1 flex-col gap-4">
				<div className="flex flex-wrap items-start justify-between gap-3">
					<div className="min-w-0">
						<p className="text-pretty text-muted-foreground text-sm">
							{personName(payload.lowPatron)} and{" "}
							{personName(payload.highPatron)} disagree about
						</p>
						<p className="line-clamp-2 text-balance font-semibold text-foreground text-xl leading-tight tracking-tight sm:text-2xl">
							{payload.title}
						</p>
					</div>
					<Button
						type="button"
						variant="secondary"
						size="pill"
						onClick={() =>
							openQuickLog({
								...(isShow
									? { tvId: payload.tvId ?? undefined }
									: { movieId: payload.movieId ?? undefined }),
								movieTitle: payload.title,
								posterUrl,
							})
						}
					>
						Weigh in
					</Button>
				</div>
				<div className="relative h-18">
					<div
						aria-hidden
						className="absolute inset-x-0 top-5 h-1 rounded-full bg-card"
					/>
					<ul>
						<DivergencePatron patron={payload.lowPatron} />
						<DivergencePatron patron={payload.highPatron} />
					</ul>
				</div>
			</div>
		</article>
	);
}

/** One entry in the Activity timeline, drawn for what happened. */
export function CommunityActivityEntry({ entry }: { entry: ActivityEntry }) {
	if (entry.type === "logs") {
		const [only] = entry.titles;
		return entry.titles.length === 1 && only ? (
			<SingleLogTile entry={entry} title={only} />
		) : (
			<DayLogsTile entry={entry} />
		);
	}

	const { item } = entry;
	if (item.kind === "review") {
		const review = mapCommunityReviewRow(item.payload);
		return review ? <CommunityReviewCard review={review} layout="row" /> : null;
	}
	if (item.kind === "list") {
		return <ListTile payload={item.payload as ListPayload} at={item.at} />;
	}
	return isFeedRatingDivergencePayload(item.payload) ? (
		<DivergenceTile payload={item.payload} />
	) : null;
}
