"use client";

import { cn } from "@still/ui/lib/utils";
import { memo, type ReactNode } from "react";

import { itemDateLabel, type RoadmapItem } from "@/lib/roadmap";

import { useRoadmapActions } from "./roadmap-context";
import { RoadmapStatusMark } from "./roadmap-status-mark";
import { RoadmapVoteButton } from "./roadmap-vote-button";

type RowProps = {
	item: RoadmapItem;
	leading?: ReactNode;
	children?: ReactNode;
	/** Off where the heading above already says when. */
	hasDate?: boolean;
};

/** One feature in a list. The whole row opens it; voting is its own button. */
export function RoadmapRow(props: RowProps) {
	const { votes, vote, open } = useRoadmapActions();
	return (
		<RowBody
			{...props}
			count={votes.count(props.item)}
			isVoted={votes.isVoted(props.item)}
			onVote={vote}
			onOpen={open}
		/>
	);
}

/** Drawn again only when its own feature or vote changes. */
const RowBody = memo(function RowBody({
	item,
	leading,
	children,
	hasDate = false,
	count,
	isVoted,
	onVote,
	onOpen,
}: RowProps & {
	count: number;
	isVoted: boolean;
	onVote: (item: RoadmapItem) => void;
	onOpen: (item: RoadmapItem) => void;
}) {
	const facts = [hasDate ? itemDateLabel(item) : null, item.area].filter(
		Boolean,
	);
	return (
		<li className="relative flex flex-wrap items-center gap-x-4 gap-y-3 rounded-3xl p-4 transition-colors duration-150 has-[[data-open]:focus-visible]:ring-2 has-[[data-open]:focus-visible]:ring-white sm:flex-nowrap sm:gap-x-6 sm:px-6 sm:py-5 [@media(hover:hover)]:hover:bg-foreground/5">
			{leading}
			<div
				className={cn(
					"min-w-0 flex-1",
					// Narrow enough to stay beside its number on a 320px screen.
					leading ? "basis-46" : "basis-52",
				)}
			>
				<h3 className="text-pretty font-semibold text-foreground text-lg leading-snug tracking-tight">
					<button
						type="button"
						data-open
						onClick={() => onOpen(item)}
						className="cursor-pointer text-left outline-none after:absolute after:inset-0 after:rounded-3xl"
					>
						{item.title}
					</button>
				</h3>
				<p className="mt-1 max-w-[62ch] text-pretty text-base text-foreground/75">
					{item.summary}
				</p>
				<p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-foreground/70 text-sm">
					<RoadmapStatusMark status={item.status} className="text-foreground" />
					{facts.map((fact) => (
						<span key={fact}>{fact}</span>
					))}
				</p>
				{children}
			</div>
			<RoadmapVoteButton
				item={item}
				count={count}
				isVoted={isVoted}
				onToggle={() => onVote(item)}
				className={cn(
					"relative z-10",
					// Wraps under the text, not under the number before it.
					leading && "max-sm:ml-11",
				)}
			/>
		</li>
	);
});
