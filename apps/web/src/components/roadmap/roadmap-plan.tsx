"use client";

import { ChevronDownGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronDownGlyph18";
import { cn } from "@still/ui/lib/utils";
import type { ReactNode } from "react";

import {
	LANDING_FOCUS_CLASS,
	LANDING_PANEL_CLASS,
} from "@/app/_marketing/landing-section";
import { groupByPeriod, type RoadmapItem, releasedItems } from "@/lib/roadmap";

import { RoadmapRow } from "./roadmap-row";

const GRID_CLASS =
	"grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] lg:gap-10";
const PERIOD_CLASS =
	"text-balance font-semibold text-2xl text-foreground tracking-tight sm:text-3xl";

/** What is coming, one block per period, soonest first. */
export function RoadmapPlan({ items }: { items: readonly RoadmapItem[] }) {
	const released = releasedItems(items);
	return (
		<div className="grid gap-12 lg:gap-16">
			{groupByPeriod(items).map((group) => (
				<section
					key={group.id}
					aria-labelledby={`roadmap-period-${group.id}`}
					className={GRID_CLASS}
				>
					<div className="self-start lg:sticky lg:top-32 lg:pt-5">
						<h2 id={`roadmap-period-${group.id}`} className={PERIOD_CLASS}>
							{group.label}
						</h2>
						{group.months ? (
							<p className="mt-1 text-base text-foreground/65">
								{group.months}
							</p>
						) : null}
					</div>
					<RowPanel>
						{group.items.map((item) => (
							<RoadmapRow
								key={item.id}
								item={item}
								hasDate={Boolean(item.endPeriod)}
							/>
						))}
					</RowPanel>
				</section>
			))}
			{released.length > 0 ? (
				<details className="group">
					<summary
						className={cn(
							"flex min-h-14 cursor-pointer select-none list-none items-center gap-3 rounded-lg [&::-webkit-details-marker]:hidden",
							PERIOD_CLASS,
							LANDING_FOCUS_CLASS,
						)}
					>
						Released
						<span className="font-medium text-foreground/60 text-xl tabular-nums">
							{released.length}
						</span>
						<ChevronDownGlyph18
							aria-hidden
							className="size-5 text-foreground/65 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
						/>
					</summary>
					<div className="mt-4">
						<RowPanel>
							{released.map((item) => (
								<RoadmapRow key={item.id} item={item} hasDate />
							))}
						</RowPanel>
					</div>
				</details>
			) : null}
		</div>
	);
}

export function RowPanel({
	children,
	isOrdered = false,
}: {
	children: ReactNode;
	isOrdered?: boolean;
}) {
	const List = isOrdered ? "ol" : "ul";
	return (
		<List className={cn(LANDING_PANEL_CLASS, "grid gap-1 bg-background p-2")}>
			{children}
		</List>
	);
}
