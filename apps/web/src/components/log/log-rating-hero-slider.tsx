"use client";

import { cn } from "@still/ui/lib/utils";
import { DistortionWave, type DistortionWaveHandle } from "distortion-waves";
import {
	animate,
	motion,
	useMotionValue,
	useReducedMotion,
	useTransform,
} from "motion/react";
import {
	type CSSProperties,
	type KeyboardEvent as ReactKeyboardEvent,
	type ReactNode,
	type PointerEvent as ReactPointerEvent,
	type Ref,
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
import {
	RATING_SWELL_MS,
	ratingSwellAt,
	ratingSwellFrame,
	ratingSwellPath,
} from "@/lib/rating-swell";
import { useSliderTouchGate } from "@/lib/use-slider-touch-gate";

import "@/components/log/log-rating-perfect.css";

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
/** Room above and below the track for the swell, as a share of its height. */
const SWELL_PAD = 0.25;
/** Wave colour at 0, matching the red fill. */
const WAVE_MIN_COLOR = "#d9262b";
/**
 * The rating is already set: a short gather and a quick ring, tuned for a pill
 * a few dozen pixels tall rather than a whole sheet.
 */
const END_WAVE_STYLE = {
	anticipation: 0.2,
	travel: 1.6,
	particleCount: 24,
} as const;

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
 * at **0**. Arriving at **10** squashes the thumb against the end and sends the
 * push back through the track as one swell, which colours the bar and lifts each
 * dot on its way. With `sweepAtEnds`, settling on a new 0 sends a Libraries.dev
 * distortion wave out of the thumb, drawn inside the track only.
 */
export function LogRatingHeroSlider({
	value,
	onChange,
	averageRating,
	size = "md",
	showEndLabels = true,
	ariaLabel = "Your rating",
	sweepAtEnds = false,
	isUnrated = false,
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
	/** Letting go at **0** rings a distortion wave out of the thumb, inside the track. */
	sweepAtEnds?: boolean;
	/** No score yet: the thumb shows a quiet dash instead of a 0.0 that reads as a score. */
	isUnrated?: boolean;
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
	const thumbRef = useRef<HTMLSpanElement>(null);
	const endWaveRef = useRef<DistortionWaveHandle>(null);
	const touchGate = useSliderTouchGate();
	/** Track bounds for the drag in progress; `null` when nothing is being dragged. */
	const dragRectRef = useRef<DOMRect | null>(null);
	const prevDisplayRef = useRef<number | null>(null);
	/** Score when the drag began, and the last one it set: the wave plays only for a new 0. */
	const dragStartRef = useRef<number | null>(null);
	const lastDragRef = useRef<number | null>(null);
	const [trackWidth, setTrackWidth] = useState(0);
	const [isDragging, setIsDragging] = useState(false);
	/** Focused by pressing the track: the keyboard outline waits for a key. */
	const [isPointerFocus, setIsPointerFocus] = useState(false);
	const [dragValue, setDragValue] = useState<number | null>(null);
	const rootRef = useRef<HTMLDivElement>(null);
	const swellRef = useRef<HTMLSpanElement>(null);
	const dotsRef = useRef<HTMLSpanElement>(null);

	const displayValue = isDragging && dragValue != null ? dragValue : value;
	const isMax = displayValue >= MAX_RATING;
	const showUnrated = isUnrated && !isDragging;
	const isMin = displayValue <= 0 && !showUnrated;
	const label = formatLogRatingDisplay(displayValue);
	const valueText = showUnrated ? "Not rated" : `${label} out of 10`;

	const ratio = useMotionValue(displayValue / MAX_RATING);
	const thumbScaleX = useMotionValue(1);
	const thumbScaleY = useMotionValue(1);
	const trackNudge = useMotionValue(0);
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

	// Each time the score lands on 10 (not on mount, not while held there).
	useLayoutEffect(() => {
		const prev = prevDisplayRef.current;
		prevDisplayRef.current = displayValue;
		if (prev === null || prev >= MAX_RATING || displayValue < MAX_RATING) {
			return;
		}
		const root = rootRef.current;
		const swell = swellRef.current;
		const track = trackRef.current;
		if (reduceMotion || !root || !swell || !track) return;

		const size = { width: track.clientWidth, height: slotPx };
		const dots = Array.from(dotsRef.current?.children ?? []) as HTMLElement[];
		const drawSwell = (progress: number) => {
			const frame = ratingSwellFrame(progress, size);
			root.style.setProperty("--swell-from", `${frame.colorFrom}px`);
			swell.style.clipPath = `path("${ratingSwellPath(frame, size, slotPx * SWELL_PAD)}")`;
			dots.forEach((dot, index) => {
				const x = slotPx / 2 + (index / MAX_RATING) * (size.width - slotPx);
				const push = ratingSwellAt(x, frame.crest, size);
				dot.style.transform = `translateX(${-4 * push}px) scale(${1 + 1.1 * push})`;
			});
		};
		const clearSwell = () => {
			delete root.dataset.swelling;
			root.style.removeProperty("--swell-from");
			swell.style.clipPath = "";
			for (const dot of dots) dot.style.transform = "";
		};

		root.dataset.swelling = "";
		drawSwell(0);
		const swellRun = animate(0, 1, {
			duration: RATING_SWELL_MS / 1000,
			ease: [0.3, 0.1, 0.5, 1],
			onUpdate: drawSwell,
			onComplete: clearSwell,
		});
		const impact = { duration: 0.5, times: [0, 0.16, 0.5, 1] };
		const runs = [
			swellRun,
			animate(thumbScaleX, [1, 0.8, 1.06, 1], impact),
			animate(thumbScaleY, [1, 1.1, 0.97, 1], impact),
			animate(trackNudge, [0, 3, -1, 0], impact),
		];
		return () => {
			for (const run of runs) run.stop();
			for (const scale of [thumbScaleX, thumbScaleY]) scale.jump(1);
			trackNudge.jump(0);
			clearSwell();
		};
	}, [
		displayValue,
		reduceMotion,
		slotPx,
		thumbScaleX,
		thumbScaleY,
		trackNudge,
	]);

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

	/** Ring of colour out of the thumb when the score settles on a new 0 — inside the track only. */
	function sweepAtEnd(settled: number, before: number | null) {
		if (!sweepAtEnds || settled === before) return;
		// 10 has its own swell.
		if (settled !== 0) return;
		// Next frame: the thumb has settled.
		requestAnimationFrame(() => {
			endWaveRef.current?.play({ source: thumbRef.current ?? undefined });
		});
	}

	function setFromPointer(clientX: number) {
		const el = trackRef.current;
		if (!el) return;
		const rect = dragRectRef.current ?? el.getBoundingClientRect();
		const next = ratingFromPointer(rect, clientX, slotPx);
		lastDragRef.current = next;
		setDragValue(next);
		onChange(next);
	}

	function startDrag(e: ReactPointerEvent<HTMLDivElement>) {
		const el = trackRef.current;
		if (!el) return;
		setIsPointerFocus(true);
		el.focus({ preventScroll: true });
		dragRectRef.current = el.getBoundingClientRect();
		el.setPointerCapture(e.pointerId);
		dragStartRef.current = latestValueRef.current;
		setIsDragging(true);
		setFromPointer(e.clientX);
	}

	function handlePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
		if (e.button !== 0) return;
		if (!touchGate.press(e)) return;
		e.preventDefault();
		startDrag(e);
	}

	function handlePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
		if (touchGate.move(e)) startDrag(e);
		else if (dragRectRef.current) setFromPointer(e.clientX);
	}

	function handlePointerUp(e: ReactPointerEvent<HTMLDivElement>) {
		if (touchGate.release()) startDrag(e);
		finishDrag(e);
	}

	function handlePointerCancel(e: ReactPointerEvent<HTMLDivElement>) {
		touchGate.cancel();
		finishDrag(e);
	}

	function finishDrag(e: ReactPointerEvent<HTMLDivElement>) {
		if (!dragRectRef.current) return;
		const el = trackRef.current;
		if (el?.hasPointerCapture(e.pointerId)) {
			el.releasePointerCapture(e.pointerId);
		}
		dragRectRef.current = null;
		setIsDragging(false);
		setDragValue(null);
		if (lastDragRef.current != null) {
			sweepAtEnd(lastDragRef.current, dragStartRef.current);
		}
		dragStartRef.current = null;
		lastDragRef.current = null;
	}

	function handleKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
		setIsPointerFocus(false);
		const next = keyboardTarget(e, latestValueRef.current);
		if (next === null) return;
		e.preventDefault();
		const before = latestValueRef.current;
		latestValueRef.current = next;
		onChange(next);
		if (!e.repeat) sweepAtEnd(next, before);
	}

	return (
		<div
			ref={rootRef}
			className={cn("log-rating-hero w-full", className)}
			data-max={isMax ? "" : undefined}
			data-min={isMin ? "" : undefined}
		>
			<motion.div className="relative" style={{ x: trackNudge }}>
				<div
					ref={trackRef}
					role="slider"
					tabIndex={0}
					aria-labelledby={labelId}
					aria-valuemin={0}
					aria-valuemax={MAX_RATING}
					aria-valuenow={displayValue}
					aria-valuetext={valueText}
					className={cn(
						"log-rating-hero__track relative isolate w-full cursor-grab touch-pan-y select-none overflow-hidden rounded-full bg-card [-webkit-tap-highlight-color:transparent]",
						"outline-none",
						!isPointerFocus &&
							"focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
						isDragging && "cursor-grabbing",
					)}
					style={{ height: slotPx }}
					onPointerDown={handlePointerDown}
					onPointerMove={handlePointerMove}
					onPointerUp={handlePointerUp}
					onPointerCancel={handlePointerCancel}
					onKeyDown={handleKeyDown}
					onBlur={() => setIsPointerFocus(false)}
				>
					<TrackWave
						isEnabled={sweepAtEnds}
						waveRef={endWaveRef}
						color={WAVE_MIN_COLOR}
						cornerRadius={slotPx / 2}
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
						</motion.div>
						{/* Over the track's own edge, so no line of it shows through the bulge. */}
						<span
							ref={swellRef}
							className="log-rating-hero__swell"
							style={
								{ "--swell-pad": `${slotPx * SWELL_PAD}px` } as CSSProperties
							}
							aria-hidden
						/>
						{/* Whole-point dots sit centred on each thumb stop (Figma: 46 % opacity). */}
						<span
							ref={dotsRef}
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
							ref={thumbRef}
							className={cn(
								"log-rating-hero__thumb pointer-events-none absolute top-0 left-0 z-10 flex items-center justify-center rounded-full font-semibold tabular-nums tracking-tight transition-colors duration-200 motion-reduce:transition-none",
								showUnrated
									? "bg-[color-mix(in_oklab,var(--foreground)_25%,var(--card))] text-foreground/80"
									: "bg-white text-neutral-950",
								thumbText,
							)}
							style={{
								x: thumbX,
								y: insetPx,
								width: thumbPx,
								height: thumbPx,
								scaleX: thumbScaleX,
								scaleY: thumbScaleY,
							}}
							aria-hidden
						>
							{showUnrated ? (
								<span className="h-0.5 w-2 rounded-full bg-current" />
							) : (
								<LogRatingRollingNumber
									value={displayValue}
									label={label}
									reduceMotion={reduceMotion}
									className="inline-flex"
								/>
							)}
						</motion.span>
					</TrackWave>
				</div>
			</motion.div>
			{showEndLabels ? (
				<div className="mt-1.5 flex items-center justify-between px-1 font-medium text-[11px] text-muted-foreground">
					<span className="log-rating-hero__bottom-label">Disgusting</span>
					<span className="log-rating-hero__top-label">Masterpiece</span>
				</div>
			) : null}
			<p id={labelId} className="sr-only">
				{ariaLabel}: {valueText}
				{averageRating != null
					? `; average from other viewers ${formatLogRatingDisplay(averageRating)}`
					: ""}
			</p>
		</div>
	);
}

/**
 * The track's visuals with a wave over them that never leaves the pill. The
 * wave pictures nothing (`capture={false}`): it lays its colour, rim and dots
 * over the live track instead of bending a snapshot of it, so the thumb and
 * fill never lag or ghost while it plays. It sits under the thumb (z-10).
 * Without `isEnabled` (category rows) no WebGL canvas mounts.
 */
function TrackWave({
	isEnabled,
	waveRef,
	color,
	cornerRadius,
	children,
}: {
	isEnabled: boolean;
	waveRef: Ref<DistortionWaveHandle>;
	color: string;
	cornerRadius: number;
	children: ReactNode;
}) {
	return (
		<>
			{children}
			{isEnabled ? (
				<DistortionWave
					ref={waveRef}
					aria-hidden
					type="center"
					palette={color}
					waveStyle={END_WAVE_STYLE}
					cornerRadius={cornerRadius}
					capture={false}
					prewarm={false}
					live={false}
					className="pointer-events-none absolute inset-0 z-[5] overflow-hidden rounded-full"
				/>
			) : null}
		</>
	);
}
