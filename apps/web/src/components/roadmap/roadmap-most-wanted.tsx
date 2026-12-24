"use client";

import { useState } from "react";

import { isVotable, type RoadmapItem } from "@/lib/roadmap";

import { useRoadmapActions } from "./roadmap-context";
import { RowPanel } from "./roadmap-plan";
import { RoadmapRow } from "./roadmap-row";

/** Features still open to votes, with a line showing how they compare. */
export function RoadmapMostWanted({
	items,
}: {
	items: readonly RoadmapItem[];
}) {
	const { votes } = useRoadmapActions();
	// Sorted once on opening, so a row never moves away under the pointer.
	const [order] = useState(() =>
		items
			.filter((item) => isVotable(item.status))
			.sort((a, b) => votes.count(b) - votes.count(a))
			.map((item) => item.id),
	);
	const open = order.flatMap((id) => {
		const item = items.find((entry) => entry.id === id);
		return item && isVotable(item.status) ? [item] : [];
	});
	const most = Math.max(1, ...open.map((item) => votes.count(item)));

	if (open.length === 0) {
		return (
			<p className="py-16 text-center text-foreground/75 text-lg">
				Nothing is open to votes right now.
			</p>
		);
	}
	return (
		<RowPanel isOrdered>
			{open.map((item, index) => (
				<RoadmapRow
					key={item.id}
					item={item}
					hasDate
					leading={
						<span
							aria-hidden
							className="w-7 shrink-0 self-start font-semibold text-2xl text-foreground/55 tabular-nums leading-tight tracking-tight sm:w-9"
						>
							{index + 1}
						</span>
					}
				>
					<span
						aria-hidden
						className="mt-4 block h-1.5 overflow-hidden rounded-full bg-foreground/10"
					>
						<span
							className="block size-full rounded-full bg-foreground/75 transition-transform duration-300 ease-out motion-reduce:transition-none"
							style={{
								transform: `translateX(${(votes.count(item) / most - 1) * 100}%)`,
							}}
						/>
					</span>
				</RoadmapRow>
			))}
		</RowPanel>
	);
}
