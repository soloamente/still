"use client";

import { cn } from "@still/ui/lib/utils";
import { useLayoutEffect, useRef, useState } from "react";

import {
	LANDING_FOCUS_CLASS,
	LANDING_PANEL_CLASS,
} from "@/app/_marketing/landing-section";
import { LANDING_QUIET_PILL_CLASS } from "@/app/_marketing/landing-sign-up-link";
import {
	itemDateLabel,
	ROADMAP_STATUS_LABELS,
	type Timeline,
	type TimelineBar,
} from "@/lib/roadmap";
import { useDragScroll } from "@/lib/use-drag-scroll";

import { useRoadmapActions } from "./roadmap-context";
import { ROADMAP_BAR_CLASS, RoadmapStatusIcon } from "./roadmap-status-mark";
import { RoadmapTabs } from "./roadmap-tabs";

type Zoom = "year" | "all";

const ZOOMS = [
	{ id: "year", label: "One year" },
	{ id: "all", label: "Everything" },
] as const;

const ZOOM_MS = 320;
const ZOOM_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
/** Where today sits in the window: near the left, with what's next beside it. */
const TODAY_AT = 0.2;
/** Titles of late bars run left from the bar's end, so none leave the chart. */
const LATE_BAR_FROM = 0.6;
const THIRDS = ["Early", "Mid", "Late"];
const MAX_YEARS_WITH_THIRDS = 4;

type Snapshot = Map<Element, DOMRect>;

function isReducedMotion(): boolean {
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Only what is on screen: zooming never moves a row up or down. */
function snapshot(root: HTMLElement): Snapshot {
	const visible = [...root.querySelectorAll("[data-zoom-row]")].filter(
		(row) => {
			const { top, bottom } = row.getBoundingClientRect();
			return bottom > 0 && top < window.innerHeight;
		},
	);
	const parts = visible.flatMap((row) => [
		...row.querySelectorAll("[data-zoom]"),
	]);
	return new Map(parts.map((el) => [el, el.getBoundingClientRect()]));
}

/** Plays each part from where it was. Transform only, off the main thread. */
function playZoom(before: Snapshot): void {
	const moves = [...before].flatMap(([el, from]) => {
		const to = el.getBoundingClientRect();
		if (to.width === 0 || from.width === 0) return [];
		const scale =
			el.getAttribute("data-zoom") === "bar" ? from.width / to.width : 1;
		return [{ el, shift: from.left - to.left, scale }];
	});
	for (const { el, shift, scale } of moves) {
		el.animate(
			[
				{ transform: `translateX(${shift}px) scaleX(${scale})` },
				{ transform: "none" },
			],
			{ duration: ZOOM_MS, easing: ZOOM_EASE },
		);
	}
}

/** Bars on a dated grid. Phones get `RoadmapLine` instead. */
export function RoadmapChart({ timeline }: { timeline: Timeline }) {
	const scroller = useRef<HTMLDivElement>(null);
	const pending = useRef<{ before: Snapshot; focus: number } | null>(null);
	const [zoom, setZoom] = useState<Zoom>("year");
	const years = timeline.months / 12;
	const { today } = timeline;
	useDragScroll(scroller);

	// Opens on today.
	useLayoutEffect(() => {
		const node = scroller.current;
		if (!node) return;
		node.scrollLeft = today * node.scrollWidth - TODAY_AT * node.clientWidth;
	}, [today]);

	useLayoutEffect(() => {
		const node = scroller.current;
		const zoomed = pending.current;
		pending.current = null;
		// `zoom` is what changed the layout this effect measures.
		if (!node || !zoomed || !zoom) return;
		node.scrollLeft =
			zoomed.focus * node.scrollWidth - TODAY_AT * node.clientWidth;
		if (!isReducedMotion()) playZoom(zoomed.before);
	}, [zoom]);

	const changeZoom = (next: Zoom, focus?: number) => {
		const node = scroller.current;
		if (!node || next === zoom) return;
		pending.current = {
			before: snapshot(node),
			focus:
				focus ??
				(zoom === "all"
					? today
					: (node.scrollLeft + TODAY_AT * node.clientWidth) / node.scrollWidth),
		};
		setZoom(next);
	};

	const goToToday = () => {
		const node = scroller.current;
		if (!node) return;
		if (zoom === "all") {
			changeZoom("year", today);
			return;
		}
		node.scrollTo({
			left: today * node.scrollWidth - TODAY_AT * node.clientWidth,
			behavior: isReducedMotion() ? "auto" : "smooth",
		});
	};

	return (
		<div className={cn(LANDING_PANEL_CLASS, "bg-background p-3")}>
			{years > 1 ? (
				<div className="flex items-center justify-between gap-3 pb-3">
					<RoadmapTabs
						label="Zoom"
						value={zoom}
						options={ZOOMS}
						onChange={(next) => changeZoom(next)}
						className="w-64"
					/>
					<button
						type="button"
						onClick={goToToday}
						className={cn(
							LANDING_QUIET_PILL_CLASS,
							"h-12 cursor-pointer bg-card",
						)}
					>
						Go to today
					</button>
				</div>
			) : null}
			{/* biome-ignore lint/a11y/useSemanticElements: a section would need its own heading. */}
			<div
				ref={scroller}
				role="region"
				aria-label="Timeline, scrolls sideways"
				// biome-ignore lint/a11y/noNoninteractiveTabindex: arrow keys scroll it.
				tabIndex={0}
				data-lenis-prevent-horizontal
				className={cn(
					"roadmap-scroller overflow-x-auto overflow-y-hidden overscroll-x-contain rounded-3xl bg-card pb-4",
					LANDING_FOCUS_CLASS,
				)}
			>
				<div
					className="relative"
					style={{ width: zoom === "year" ? `${years * 100}%` : "100%" }}
				>
					<Grid timeline={timeline} />
					<ol className="relative grid gap-1.5 pt-28">
						{timeline.bars.map((bar) => (
							<ChartBar key={bar.item.id} bar={bar} />
						))}
					</ol>
				</div>
			</div>
		</div>
	);
}

/** Years, their three parts and the today line. Each bar says its own dates. */
function Grid({ timeline }: { timeline: Timeline }) {
	const years = timeline.months / 12;
	const hasThirds = years <= MAX_YEARS_WITH_THIRDS;
	return (
		<div
			aria-hidden
			data-zoom-row
			className="absolute inset-0 flex select-none"
		>
			{Array.from({ length: years }, (_, index) => {
				const year = timeline.start / 12 + index;
				return (
					<div
						key={year}
						data-zoom="grid"
						className="relative h-full flex-1 border-foreground/12 border-l first:border-l-0"
					>
						<p className="sticky left-0 inline-block px-4 pt-4 font-semibold text-foreground text-lg tabular-nums">
							{year}
						</p>
						{hasThirds ? (
							<div className="absolute inset-0 flex">
								{THIRDS.map((third) => (
									<span
										key={third}
										className="flex-1 border-foreground/6 border-l px-4 pt-12 text-foreground/65 text-sm first:border-l-0"
									>
										{third}
									</span>
								))}
							</div>
						) : null}
					</div>
				);
			})}
			<span
				data-zoom="grid"
				className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground"
				style={{ left: `${timeline.today * 100}%` }}
			>
				<span className="absolute top-20 left-0 rounded-r-full bg-foreground py-1 pr-3 pl-2 font-semibold text-card text-sm">
					Today
				</span>
			</span>
		</div>
	);
}

function ChartBar({ bar }: { bar: TimelineBar }) {
	const { open } = useRoadmapActions();
	const { item } = bar;
	const isLate = bar.left > LATE_BAR_FROM;
	return (
		<li data-zoom-row className="relative h-12">
			<button
				type="button"
				onClick={() => open(item)}
				aria-label={`${item.title}, ${ROADMAP_STATUS_LABELS[item.status]}, ${itemDateLabel(item)}`}
				className="group absolute inset-y-0.5 flex cursor-pointer items-center rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset"
				style={{
					left: `${bar.left * 100}%`,
					width: `${bar.width * 100}%`,
					justifyContent: isLate ? "flex-end" : "flex-start",
				}}
			>
				<span
					data-zoom="bar"
					className={cn(
						"absolute inset-0 origin-left rounded-2xl transition-opacity duration-150 [@media(hover:hover)]:group-hover:opacity-80",
						ROADMAP_BAR_CLASS[item.status],
					)}
				/>
				{/* Sticks to the edge, so a long bar keeps its name in view. */}
				<span
					data-zoom="label"
					className="sticky right-3 left-3 mx-3 flex max-w-[34rem] shrink-0 items-center gap-2 whitespace-nowrap font-medium text-base text-foreground"
				>
					<RoadmapStatusIcon status={item.status} />
					<span className="truncate">{item.title}</span>
				</span>
			</button>
		</li>
	);
}
