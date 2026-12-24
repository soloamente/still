import { cn } from "@still/ui/lib/utils";
import Image from "next/image";

import { DiaryLogRatingLabel } from "@/components/diary/diary-log-rating-label";
import { FeedListingThumb } from "@/components/feed/feed-listing-thumb";
import { ListShelfCardFace } from "@/components/list/list-shelf-card-face";
import { COMMUNITY_FEED_META_PILL_CLASS } from "@/lib/community-feed-row-layout";

import { LANDING_BENTO, type LandingBentoTileId } from "./landing-content";
import { landingCoverUrl } from "./landing-cover";
import { LANDING_PANEL_CLASS, LANDING_WIDTH_CLASS } from "./landing-section";

/** Lists and friends, each a full row shown with the app's own piece. */
export function LandingBento() {
	return LANDING_BENTO.tiles.map((tile) => (
		<article key={tile.id} className={cn(LANDING_PANEL_CLASS, "bg-background")}>
			<div
				className={cn(
					LANDING_WIDTH_CLASS,
					"grid gap-8 p-5 font-sans sm:p-10 lg:grid-cols-12 lg:items-center lg:gap-10 lg:py-16",
				)}
			>
				<div className="lg:col-span-4">
					<h2 className="text-balance font-semibold text-3xl text-foreground tracking-tight sm:text-4xl xl:text-5xl">
						{tile.label}
					</h2>
					<p className="mt-3 max-w-[34ch] text-pretty text-base text-foreground/80 sm:text-xl">
						{tile.body}
					</p>
				</div>
				<div className="min-w-0 lg:col-span-8">
					<TileSpecimen id={tile.id} />
				</div>
			</div>
		</article>
	));
}

function TileSpecimen({ id }: { id: LandingBentoTileId }) {
	switch (id) {
		case "activity":
			return <ActivitySpecimen />;
		case "lists":
			return <ListSpecimen />;
		default: {
			const unreachable: never = id;
			return unreachable;
		}
	}
}

/** The same list cards as `/lists`. */
function ListSpecimen() {
	return (
		<ul className="grid gap-3 sm:grid-cols-3 sm:gap-4">
			{LANDING_BENTO.lists.map((list, index) => (
				<li
					key={list.title}
					className={cn("group/shelf", index > 1 && "hidden sm:block")}
				>
					<ListShelfCardFace
						title={list.title}
						metaLine={list.metaLine}
						railPosterUrls={list.items.map(landingCoverUrl)}
						likesCount={0}
						isPublic
						isSharedList={false}
					/>
				</li>
			))}
		</ul>
	);
}

/** Rows from the Activity feed. Not links: these people are made up. */
function ActivitySpecimen() {
	return (
		<ul className="flex flex-col gap-2 font-sans">
			{LANDING_BENTO.activity.map((row) => (
				<li
					key={row.name}
					className="flex items-start gap-4 rounded-2xl bg-card p-4"
				>
					<FeedListingThumb
						title={row.item.title}
						posterUrl={landingCoverUrl(row.item)}
						linkable={false}
						className="w-16 sm:w-20"
					/>
					<div className="flex min-w-0 flex-1 flex-col items-start gap-2">
						<div className="flex min-w-0 items-center gap-2.5">
							<Image
								src={row.portrait}
								alt=""
								width={32}
								height={32}
								className="size-8 shrink-0 rounded-full object-cover"
							/>
							<p className="min-w-0 text-pretty text-muted-foreground text-sm leading-snug">
								<span className="font-medium text-foreground">{row.name}</span>{" "}
								{row.verb} · {row.time}
							</p>
						</div>
						<p className="text-balance text-foreground text-lg leading-snug tracking-tight">
							{row.item.title}
						</p>
						<span
							className={cn(COMMUNITY_FEED_META_PILL_CLASS, "bg-background")}
						>
							<DiaryLogRatingLabel stored={row.score * 10} />
						</span>
					</div>
				</li>
			))}
		</ul>
	);
}
