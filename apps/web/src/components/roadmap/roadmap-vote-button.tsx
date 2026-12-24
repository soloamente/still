"use client";

import { ChevronDownGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronDownGlyph18";
import { cn } from "@still/ui/lib/utils";
import { useState } from "react";

import { LANDING_FOCUS_CLASS } from "@/app/_marketing/landing-section";
import { isVotable, type RoadmapItem, votesLabel } from "@/lib/roadmap";

/** One press votes, another takes it back. Closed features show their total. */
export function RoadmapVoteButton({
	item,
	count,
	isVoted,
	onToggle,
	hasWord = false,
	className,
}: {
	item: RoadmapItem;
	count: number;
	isVoted: boolean;
	onToggle: () => void;
	/** Says "Vote" next to the count, where there is room. */
	hasWord?: boolean;
	className?: string;
}) {
	// Nothing moves on arrival, only after a press.
	const [presses, setPresses] = useState(0);

	if (!isVotable(item.status)) {
		return (
			<span
				className={cn(
					"inline-flex h-11 items-center whitespace-nowrap text-foreground/70 text-sm tabular-nums",
					className,
				)}
			>
				{votesLabel(count)}
			</span>
		);
	}
	const word = isVoted ? "Voted" : "Vote";
	return (
		<button
			type="button"
			aria-pressed={isVoted}
			aria-label={`Vote for ${item.title}, ${votesLabel(count)}`}
			onClick={() => {
				setPresses((n) => n + 1);
				onToggle();
			}}
			className={cn(
				"inline-flex h-11 min-w-[4.75rem] shrink-0 cursor-pointer select-none items-center justify-center gap-2 rounded-full px-4 font-medium text-sm tabular-nums transition-[background-color,color,scale] duration-150 active:scale-[0.96] motion-reduce:active:scale-100",
				isVoted
					? "bg-foreground text-card [@media(hover:hover)]:hover:bg-foreground/90"
					: "bg-card text-foreground [@media(hover:hover)]:hover:bg-foreground/15",
				LANDING_FOCUS_CLASS,
				hasWord && "min-w-32",
				className,
			)}
		>
			<span
				key={`arrow-${presses}`}
				className={cn(presses > 0 && isVoted && "roadmap-vote-up")}
			>
				<ChevronDownGlyph18 aria-hidden className="size-3.5 rotate-180" />
			</span>
			{hasWord ? <span>{word}</span> : null}
			<span
				key={`count-${count}`}
				className={cn("inline-block", presses > 0 && "roadmap-count-in")}
			>
				{count.toLocaleString("en-US")}
			</span>
		</button>
	);
}
