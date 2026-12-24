"use client";

import { cn } from "@still/ui/lib/utils";
import { Fragment } from "react";

import {
	buildTimeline,
	itemDateLabel,
	type RoadmapItem,
	type Timeline,
} from "@/lib/roadmap";

import { RoadmapChart } from "./roadmap-chart";
import { useRoadmapActions } from "./roadmap-context";
import { RowPanel } from "./roadmap-plan";
import { RoadmapRow } from "./roadmap-row";
import { RoadmapStatusMark } from "./roadmap-status-mark";

/** A sideways chart on larger screens, a vertical line on phones. */
export function RoadmapTimeline({
	items,
	now,
}: {
	items: readonly RoadmapItem[];
	now: Date;
}) {
	const timeline = buildTimeline(items, now);
	return (
		<div className="grid gap-12">
			{timeline.bars.length > 0 ? (
				<>
					<div className="max-md:hidden">
						<RoadmapChart timeline={timeline} />
					</div>
					<div className="md:hidden">
						<RoadmapLine timeline={timeline} />
					</div>
				</>
			) : null}
			{timeline.undated.length > 0 ? (
				<section aria-labelledby="roadmap-undated">
					<h2
						id="roadmap-undated"
						className="pb-4 font-semibold text-2xl text-foreground tracking-tight"
					>
						No date yet
					</h2>
					<RowPanel>
						{timeline.undated.map((item) => (
							<RoadmapRow key={item.id} item={item} />
						))}
					</RowPanel>
				</section>
			) : null}
		</div>
	);
}

function RoadmapLine({ timeline }: { timeline: Timeline }) {
	const { open } = useRoadmapActions();
	// Today goes before the first feature that hasn't ended yet.
	const next = timeline.bars.findIndex(
		(bar) =>
			bar.item.status !== "released" && bar.left + bar.width > timeline.today,
	);
	return (
		<ol className="relative before:absolute before:inset-y-3 before:left-[0.4375rem] before:w-0.5 before:rounded-full before:bg-foreground/15">
			{timeline.bars.map(({ item }, index) => {
				const isPast = next === -1 || index < next;
				return (
					<Fragment key={item.id}>
						{index === next ? <TodayMark /> : null}
						<li className="relative pb-8 pl-9">
							<span
								aria-hidden
								className={cn(
									"absolute top-1.5 left-0.5 size-3 rounded-full ring-4 ring-card",
									isPast ? "bg-foreground/45" : "bg-foreground",
								)}
							/>
							<p className="text-base text-foreground/70">
								{itemDateLabel(item)}
							</p>
							<h3 className="mt-0.5 text-pretty font-semibold text-foreground text-lg leading-snug tracking-tight">
								<button
									type="button"
									onClick={() => open(item)}
									className="relative cursor-pointer rounded-md text-left outline-none after:absolute after:-inset-2 focus-visible:ring-2 focus-visible:ring-white"
								>
									{item.title}
								</button>
							</h3>
							<RoadmapStatusMark
								status={item.status}
								className="mt-1.5 text-foreground text-sm"
							/>
						</li>
					</Fragment>
				);
			})}
			{next === -1 ? <TodayMark /> : null}
		</ol>
	);
}

function TodayMark() {
	return (
		<li className="relative pb-8 pl-9">
			<span
				aria-hidden
				className="absolute top-1/2 left-0 h-0.5 w-6 -translate-y-[1.0625rem] bg-foreground"
			/>
			<span className="inline-block rounded-full bg-foreground px-3 py-1 font-semibold text-card text-sm">
				Today
			</span>
		</li>
	);
}
