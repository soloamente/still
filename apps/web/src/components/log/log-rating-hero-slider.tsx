"use client";

import { cn } from "@still/ui/lib/utils";
import {
	animate,
	motion,
	useMotionValue,
	useReducedMotion,
	useTransform,
} from "motion/react";
import {
	type KeyboardEvent as ReactKeyboardEvent,
	type PointerEvent as ReactPointerEvent,
	useEffect,
	useId,
	useLayoutEffect,
	useRef,
	useState,
} from "react";

import { LogRatingRollingNumber } from "@/components/log/log-rating-rolling-number";
import {
	clampLogRatingDisplay,
	formatLogRatingDisplay,
} from "@/lib/log-rating";

const MAX_RATING = 10;
/** One dot per whole point, 0–10 (Figma frame 303 track dots). */
const DOT_COUNT = MAX_RATING + 1;

/**
 * Thumb diameter and its gap to the track edge (px). `md` is the sheet's main
 * score (Figma track ≈ 1/9.5 of its width); `sm` is a per-category row.
 */
const SLIDER_SIZES = {
	md: { thumb: 38, inset: 5, dot: 6, text: "text-[15px]" },
	sm: { thumb: 24, inset: 3, dot: 4, text: "text-[11px]" },
} as const;

type SliderSize = keyof typeof SLIDER_SIZES;
/** Settle for taps, arrow keys and parent-driven changes. */
const SETTLE_TRANSITION = { duration: 0.28, ease: [0.22, 1, 0.36, 1] } as const;
/** How long the full-score state stays "celebrating" (sweep + label pop). */
const CELEBRATE_MS = 600;

function ratingFromPointer(
	rect: DOMRect,
	clientX: number,
	slot: number,
): number {
	const usable = rect.width - slot;
	if (usable <= 0) return 0;
	const ratio = (clientX - rect.left - slot / 2) / usable;
	return clampLogRatingDisplay(Math.min(1, Math.max(0, ratio)) * MAX_RATING);
}

function keyboardTarget(e: ReactKeyboardEvent, current: number): number | null {
	const step = e.shiftKey ? 1 : 0.1;
	switch (e.key) {
		case "ArrowRight":
		case "ArrowUp":
			return clampLogRatingDisplay(current + step);
		case "ArrowLeft":
		case "ArrowDown":
			return clampLogRatingDisplay(current - step);
		case "PageUp":
			return clampLogRatingDisplay(current + 1);
		case "PageDown":
			return clampLogRatingDisplay(current - 1);
		case "Home":
			return 0;
		case "End":
			return MAX_RATING;
		default:
			return null;
	}
}

/**
 * Quick Log hero rating slider (Figma frame 305): pill track, theme-gray fill,
 * the score inside the thumb (digits roll like the warmth-slider reference),
 * **Disgusting · Masterpiece** under it. The fill turns blue at **10** and red
 * at **0**; arriving at **10** plays one quick light sweep right → left, a
 * thumb pop and a glow pulse, and **Masterpiece** lights up.
 */
export function LogRatingHeroSlider({
	value,
	onChange,
	averageRating,
	size = "md",
	showEndLabels = true,
	ariaLabel = "Your rating",
	className,
}: {
	/** Display scale 0–10. */
	value: number;
	onChange: (next: number) => void;
	/** Community average on 0–10 — faint static band under the fill. */
	averageRating?: number | null;
	/** `sm` = compact row (Advanced rating categories). */
	size?: SliderSize;
	/** **Disgusting · Masterpiece** under the track. */
	showEndLabels?: boolean;
	/** Screen-reader name, e.g. the category being rated. */
	ariaLabel?: string;
	className?: string;
}) {
	const {
		thumb: thumbPx,
		inset: insetPx,
		dot: dotPx,
		text: thumbText,
	} = SLIDER_SIZES[size];
	const slotPx = thumbPx + insetPx * 2;
	const reduceMotion = useReducedMotion() ?? false;
	const labelId = useId();
	const trackRef = useRef<HTMLDivElement>(null);
	const dragRectRef = useRef<DOMRect | null>(null);
	const prevDisplayRef = useRef<number | null>(null);
	const [trackWidth, setTrackWidth] = useState(0);
	const [isDragging, setIsDragging] = useState(false);
	const [dragValue, setDragValue] = useState<number | null>(null);
	const [burstKey, setBurstKey] = useState(0);
	const [celebrating, setCelebrating] = useState(false);

	const displayValue = isDragging && dragValue != null ? dragValue : value;
	const isMax = displayValue >= MAX_RATING;
	const isMin = displayValue <= 0;
	const label = formatLogRatingDisplay(displayValue);

	const ratio = useMotionValue(displayValue / MAX_RATING);
	const thumbScale = useMotionValue(1);
	/** Latest value for key repeat — events can land before the next render. */
	const latestValueRef = useRef(displayValue);

	useEffect(() => {
		latestValueRef.current = displayValue;
	}, [displayValue]);

	useLayoutEffect(() => {
		const el = trackRef.current;
		if (!el) return;
		const measure = () => setTrackWidth(el.clientWidth);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);

	// Fill follows the pointer with no lag while dragging; otherwise it settles.
	useEffect(() => {
		const target = displayValue / MAX_RATING;
		if (isDragging || reduceMotion) {
			ratio.jump(target);
			return;
		}
		const controls = animate(ratio, target, SETTLE_TRANSITION);
		return () => controls.stop();
	}, [displayValue, isDragging, ratio, reduceMotion]);

	// Celebrate each time the score arrives at 10 (not on mount, not while held there).
	useEffect(() => {
		const prev = prevDisplayRef.current;
		prevDisplayRef.current = displayValue;
		if (prev === null || prev >= MAX_RATING || displayValue < MAX_RATING) {
			return;
		}
		setBurstKey((k) => k + 1);
		setCelebrating(true);
		if (!reduceMotion) {
			animate(thumbScale, [1, 1.14, 1], {
				duration: 0.34,
				times: [0, 0.35, 1],
				ease: ["easeOut", [0.34, 1.56, 0.64, 1]],
			});
		}
		const timer = window.setTimeout(() => setCelebrating(false), CELEBRATE_MS);
		return () => window.clearTimeout(timer);
	}, [displayValue, reduceMotion, thumbScale]);

	const usable = Math.max(0, trackWidth - slotPx);
	const thumbX = useTransform(ratio, (r) => insetPx + r * usable);
	const fillClip = useTransform(ratio, (r) => {
		const cut = Math.max(0, trackWidth - (slotPx + r * usable));
		return `inset(0 ${cut}px 0 0 round 999px)`;
	});

	const avgWidth =
		averageRating != null && Number.isFinite(averageRating)
			? slotPx + (clampLogRatingDisplay(averageRating) / MAX_RATING) * usable
			: null;

	function setFromPointer(clientX: number) {
		const el = trackRef.current;
		if (!el) return;
		const rect = dragRectRef.current ?? el.getBoundingClientRect();
		const next = ratingFromPointer(rect, clientX, slotPx);
		setDragValue(next);
		onChange(next);
	}

	function handlePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
		if (e.button !== 0) return;
		e.preventDefault();
		const el = trackRef.current;
		if (!el) return;
		el.focus({ preventScroll: true });
		dragRectRef.current = el.getBoundingClientRect();
		el.setPointerCapture(e.pointerId);
		setIsDragging(true);
		setFromPointer(e.clientX);
	}

	function handlePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
		if (!isDragging) return;
		setFromPointer(e.clientX);
	}

	function finishDrag(e: ReactPointerEvent<HTMLDivElement>) {
		if (!isDragging) return;
		const el = trackRef.current;
		if (el?.hasPointerCapture(e.pointerId)) {
			el.releasePointerCapture(e.pointerId);
		}
		dragRectRef.current = null;
		setIsDragging(false);
		setDragValue(null);
	}

	function handleKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
		const next = keyboardTarget(e, latestValueRef.current);
		if (next === null) return;
		e.preventDefault();
		latestValueRef.current = next;
		onChange(next);
	}

	return (
		<div
			className={cn("log-rating-hero w-full", className)}
			data-max={isMax ? "" : undefined}
			data-min={isMin ? "" : undefined}
			data-celebrating={celebrating ? "" : undefined}
		>
			<div className="relative">
				<span className="log-rating-hero__glow" aria-hidden />
				<div
					ref={trackRef}
					role="slider"
					tabIndex={0}
					aria-labelledby={labelId}
					aria-valuemin={0}
					aria-valuemax={MAX_RATING}
					aria-valuenow={displayValue}
					aria-valuetext={`${label} out of 10`}
					className={cn(
						"relative isolate w-full cursor-grab touch-none select-none overflow-hidden rounded-full bg-card [-webkit-tap-highlight-color:transparent]",
						"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
						isDragging && "cursor-grabbing",
					)}
					style={{ height: slotPx }}
					onPointerDown={handlePointerDown}
					onPointerMove={handlePointerMove}
					onPointerUp={finishDrag}
					onPointerCancel={finishDrag}
					onKeyDown={handleKeyDown}
				>
					{avgWidth != null ? (
						<span
							className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-foreground/8"
							style={{ width: avgWidth }}
							aria-hidden
						/>
					) : null}
					<motion.div
						className="log-rating-hero__fill pointer-events-none absolute inset-0"
						style={{ clipPath: fillClip }}
						aria-hidden
					>
						<span className="log-rating-hero__tint log-rating-hero__tint--min" />
						<span className="log-rating-hero__tint log-rating-hero__tint--max" />
						<span
							key={burstKey}
							className="log-rating-hero__sweep"
							data-run={burstKey > 0 ? "" : undefined}
						/>
					</motion.div>
					{/* Whole-point dots sit centred on each thumb stop (Figma: 46 % opacity). */}
					<span
						className="pointer-events-none absolute inset-y-0 flex items-center justify-between"
						style={{
							left: slotPx / 2 - dotPx / 2,
							right: slotPx / 2 - dotPx / 2,
						}}
						aria-hidden
					>
						{Array.from({ length: DOT_COUNT }, (_, i) => (
							<span
								// biome-ignore lint/suspicious/noArrayIndexKey: fixed 0–10 stops.
								key={i}
								className={cn("log-rating-hero__dot shrink-0 rounded-full")}
								style={{ width: dotPx, height: dotPx }}
							/>
						))}
					</span>
					<motion.span
						className={cn(
							"log-rating-hero__thumb pointer-events-none absolute top-0 left-0 z-10 flex items-center justify-center rounded-full bg-white font-semibold text-neutral-950 tabular-nums tracking-tight",
							thumbText,
						)}
						style={{
							x: thumbX,
							y: insetPx,
							width: thumbPx,
							height: thumbPx,
							scale: thumbScale,
						}}
						aria-hidden
					>
						<LogRatingRollingNumber
							value={displayValue}
							label={label}
							reduceMotion={reduceMotion}
							className="inline-flex"
						/>
					</motion.span>
				</div>
			</div>
			{showEndLabels ? (
				<div className="mt-1.5 flex items-center justify-between px-1 font-medium text-[11px] text-muted-foreground">
					<span className="log-rating-hero__bottom-label">Disgusting</span>
					<span className="log-rating-hero__top-label">Masterpiece</span>
				</div>
			) : null}
			<p id={labelId} className="sr-only">
				{ariaLabel}: {label} out of 10
				{averageRating != null
					? `; average from other viewers ${formatLogRatingDisplay(averageRating)}`
					: ""}
			</p>
		</div>
	);
}
