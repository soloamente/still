"use client";

import { cn } from "@still/ui/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { DetailArtworkPasitoStepper } from "@/components/movie/detail-artwork-pasito-stepper";
import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";

const EDITORIAL_RAIL_MAX_VISIBLE_STEPS = 16;

/** Hold-progress pills show a window this wide around the active slide. */
const HOLD_DOTS_MAX_VISIBLE = 9;

/** First index of a `size`-wide window that keeps `active` centered where it can. */
export function holdDotsWindowStart(
	active: number,
	total: number,
	size: number,
): number {
	if (total <= size) return 0;
	const start = active - Math.floor(size / 2);
	return Math.min(Math.max(start, 0), total - size);
}

/**
 * Pills under a rail that advances on its own — the detail hero's dots: the
 * active pill widens and fills over the hold, so it doubles as the loader.
 */
function RailHoldDots({
	total,
	active,
	holdMs,
	holdKey,
	onGoto,
	ariaLabel,
}: {
	total: number;
	active: number;
	holdMs: number;
	/** Null while the rail is paused (off screen, dragging, viewer open). */
	holdKey: string | null;
	onGoto: (index: number) => void;
	ariaLabel: string;
}) {
	const size = Math.min(total, HOLD_DOTS_MAX_VISIBLE);
	const start = holdDotsWindowStart(active, total, size);
	return (
		<div
			role="group"
			aria-label={ariaLabel}
			className="flex items-center justify-center gap-0.5"
		>
			{Array.from({ length: size }, (_, offset) => {
				const index = start + offset;
				const isActive = index === active;
				return (
					<button
						key={index}
						type="button"
						data-rail-nav
						aria-label={`Show slide ${index + 1} of ${total}`}
						aria-current={isActive ? "true" : undefined}
						onClick={() => onGoto(index)}
						className="group/dot flex h-6 items-center px-[3px] focus-visible:outline-none"
					>
						<span
							className={cn(
								"relative block h-1.5 overflow-hidden rounded-full transition-[width,background-color] duration-300 ease-out motion-reduce:transition-none",
								"group-focus-visible/dot:ring-2 group-focus-visible/dot:ring-ring",
								isActive
									? holdKey
										? "w-4 bg-foreground/30"
										: "w-4 bg-foreground/85"
									: "w-1.5 bg-foreground/30 [@media(hover:hover)]:group-hover/dot:bg-foreground/55",
							)}
						>
							{isActive && holdKey ? (
								<span
									// A new key restarts the fill with the hold timer.
									key={holdKey}
									aria-hidden
									className="hero-art-dot-fill absolute inset-0 rounded-full bg-foreground/85"
									style={{ animationDuration: `${holdMs}ms` }}
								/>
							) : null}
						</span>
					</button>
				);
			})}
		</div>
	);
}

const RAIL_FOOTER_NAV_BUTTON_CLASS = cn(
	"inline-flex size-11 shrink-0 select-none items-center justify-center rounded-full border-transparent bg-background/90 text-foreground backdrop-blur-sm [-webkit-tap-highlight-color:transparent]",
	DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
	"disabled:pointer-events-none disabled:opacity-35",
);

/**
 * Editorial rail footer — prev / Pasito / next on one row below the carousel.
 * Keeps controls out of the fixed section-nav gutter (overlay chevrons overlapped the legend).
 */
export function DetailEditorialRailFooterControls({
	totalSlides,
	activeSlideIndex,
	onPrev,
	onNext,
	onGoto,
	ariaLabel,
	getStepLabel,
	arrowsOnMobileOnly = false,
	hold,
	className,
}: {
	totalSlides: number;
	activeSlideIndex: number;
	onPrev: () => void;
	onNext: () => void;
	onGoto: (index: number) => void;
	ariaLabel: string;
	/** Review rails pass author/title labels; stills keep Pasito’s default Step N. */
	getStepLabel?: (index: number) => string;
	/** Hide prev / next from `md` up, where the rail is dragged or wheeled instead. */
	arrowsOnMobileOnly?: boolean;
	/** Rail advances on its own: hero-style pills that fill over `holdMs` replace the stepper. */
	hold?: { holdMs: number; holdKey: string | null };
	className?: string;
}) {
	if (totalSlides <= 1) return null;

	const atStart = activeSlideIndex <= 0;
	const atEnd = activeSlideIndex >= totalSlides - 1;

	return (
		<div
			className={cn(
				"mx-auto mt-4 flex items-center justify-center gap-3",
				className,
			)}
		>
			<DetailMotionButton
				type="button"
				data-rail-nav
				className={cn(
					RAIL_FOOTER_NAV_BUTTON_CLASS,
					arrowsOnMobileOnly && "md:hidden",
				)}
				aria-label="Previous slide"
				disabled={atStart}
				onClick={onPrev}
			>
				<ChevronLeft className="size-5" aria-hidden />
			</DetailMotionButton>

			{hold ? (
				<RailHoldDots
					total={totalSlides}
					active={activeSlideIndex}
					holdMs={hold.holdMs}
					holdKey={hold.holdKey}
					onGoto={onGoto}
					ariaLabel={ariaLabel}
				/>
			) : (
				<div role="tablist" aria-label={ariaLabel}>
					<DetailArtworkPasitoStepper
						count={totalSlides}
						active={activeSlideIndex}
						onStepClick={onGoto}
						getStepLabel={getStepLabel}
						maxVisible={
							totalSlides > EDITORIAL_RAIL_MAX_VISIBLE_STEPS
								? EDITORIAL_RAIL_MAX_VISIBLE_STEPS
								: undefined
						}
					/>
				</div>
			)}

			<DetailMotionButton
				type="button"
				data-rail-nav
				className={cn(
					RAIL_FOOTER_NAV_BUTTON_CLASS,
					arrowsOnMobileOnly && "md:hidden",
				)}
				aria-label="Next slide"
				disabled={atEnd}
				onClick={onNext}
			>
				<ChevronRight className="size-5" aria-hidden />
			</DetailMotionButton>
		</div>
	);
}
