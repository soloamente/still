"use client";

import { cn } from "@still/ui/lib/utils";
import { useReducedMotion } from "motion/react";
import {
	type CSSProperties,
	createContext,
	type ReactNode,
	type RefObject,
	useCallback,
	useContext,
	useEffect,
	useLayoutEffect,
	useMemo,
	useState,
} from "react";

import {
	adaptiveSeedFromArt,
	requestAdaptiveSeed,
} from "@/lib/adaptive-theme-seed";
import { useSearchDialogPeoplePortraitScrimColor } from "@/lib/use-search-dialog-people-portrait-scrim-color";

/** Hold each still long enough to read as a calm backdrop, not a slideshow. */
export const LISTING_DETAIL_HERO_ART_HOLD_MS = 9000;

/**
 * Hero geometry shared by the backdrop, the tint and the title lockup. Phones
 * get a tall portrait crop of the art (key-art feel); wider screens keep a
 * landscape band. `--detail-hero-lockup-lift` is how far above the art's foot
 * the title lockup ends, leaving the kind line, dots and actions on the fade.
 */
export const LISTING_DETAIL_HERO_GEOMETRY_CLASS = [
	"[--detail-hero-backdrop-h:min(138vw,82svh)] sm:[--detail-hero-backdrop-h:clamp(28rem,60vw,50rem)]",
	"[--detail-hero-lockup-lift:2.5rem]",
	"[--detail-hero-logo-h:5.5rem] sm:[--detail-hero-logo-h:8rem] lg:[--detail-hero-logo-h:9.5rem]",
].join(" ");

/** Share of the sampled art color in the hero tint; the rest is the raised card. */
const HERO_TINT_ART_SHARE = "55%";

type HeroArtState = {
	index: number;
	count: number;
	/** The stills advance on their own (more than one, motion allowed). */
	cycling: boolean;
	/** Bumped on a manual pick, so the active dot's fill restarts. */
	cycleKey: number;
	select: (index: number) => void;
};

const HeroArtContext = createContext<HeroArtState | null>(null);

/**
 * Which hero still is showing. The backdrop (in the detail shell) and the
 * pager dots (in the page hero) read the same index.
 */
export function ListingDetailHeroArtProvider({
	slideCount,
	children,
}: {
	slideCount: number;
	children: ReactNode;
}) {
	const reduceMotion = useReducedMotion();
	const [index, setIndex] = useState(0);
	// Bumped on a manual pick so the hold timer restarts from that still.
	const [cycleKey, setCycleKey] = useState(0);
	const canCycle = slideCount > 1 && !reduceMotion;

	// biome-ignore lint/correctness/useExhaustiveDependencies: cycleKey restarts the timer after a manual pick
	useEffect(() => {
		if (!canCycle) return;
		const id = window.setInterval(() => {
			setIndex((current) => (current + 1) % slideCount);
		}, LISTING_DETAIL_HERO_ART_HOLD_MS);
		return () => window.clearInterval(id);
	}, [canCycle, slideCount, cycleKey]);

	const select = useCallback(
		(next: number) => {
			if (slideCount < 1) return;
			setIndex(((next % slideCount) + slideCount) % slideCount);
			setCycleKey((key) => key + 1);
		},
		[slideCount],
	);

	const value = useMemo<HeroArtState>(
		() => ({
			index: slideCount > 0 ? index % slideCount : 0,
			count: slideCount,
			cycling: canCycle,
			cycleKey,
			select,
		}),
		[index, slideCount, canCycle, cycleKey, select],
	);

	return (
		<HeroArtContext.Provider value={value}>{children}</HeroArtContext.Provider>
	);
}

export function useListingDetailHeroArt(): HeroArtState | null {
	return useContext(HeroArtContext);
}

/**
 * Pager dots under the hero meta line. The active still stretches into a
 * short pill that fills while that still holds, so the change is visibly
 * coming; hidden when there is a single still.
 */
export function ListingDetailHeroArtDots({
	className,
}: {
	className?: string;
}) {
	const art = useListingDetailHeroArt();
	if (!art || art.count < 2) return null;

	return (
		<div className={cn("flex items-center justify-center gap-0.5", className)}>
			{Array.from({ length: art.count }, (_, i) => {
				const active = i === art.index;
				return (
					<button
						// biome-ignore lint/suspicious/noArrayIndexKey: dots are positional
						key={i}
						type="button"
						aria-label={`Show image ${i + 1} of ${art.count}`}
						aria-current={active ? "true" : undefined}
						onClick={() => art.select(i)}
						// Generous hit area around a small mark.
						className="group/dot flex h-6 items-center px-[3px] focus-visible:outline-none"
					>
						<span
							className={cn(
								"relative block h-1.5 overflow-hidden rounded-full transition-[width,background-color] duration-300 ease-out motion-reduce:transition-none",
								"group-focus-visible/dot:ring-2 group-focus-visible/dot:ring-ring",
								active
									? art.cycling
										? "w-4 bg-foreground/30"
										: "w-4 bg-foreground/85"
									: "w-1.5 bg-foreground/30 [@media(hover:hover)]:group-hover/dot:bg-foreground/55",
							)}
						>
							{active && art.cycling ? (
								<span
									// A new key on every advance or pick restarts the fill.
									key={`${art.index}-${art.cycleKey}`}
									aria-hidden
									className="hero-art-dot-fill absolute inset-0 rounded-full bg-foreground/85"
									style={{
										animationDuration: `${LISTING_DETAIL_HERO_ART_HOLD_MS}ms`,
									}}
								/>
							) : null}
						</span>
					</button>
				);
			})}
		</div>
	);
}

/** CSS color for the hero tint: the sampled art color mixed into the card. */
export function listingDetailHeroTintColor(rgb: string | null): string {
	// The art color at a fixed mid lightness (chroma capped): bright or
	// washed-out art can't lift the tint into a pale band under white text,
	// and on a light theme the mix still lands light under dark text.
	return rgb
		? `color-mix(in oklab, oklch(from ${rgb} 0.42 min(c, 0.12) h) ${HERO_TINT_ART_SHARE}, var(--card))`
		: "var(--card)";
}

/** The fade starts this far above the foot of the hero content. */
const HERO_TINT_FADE_LEAD_PX = 160;

/**
 * Eased stops for the fade (ease-in-out on the tint share). The fade spans
 * from just above the hero's foot to the bottom of the page, so the color
 * thins out gradually as you scroll instead of in one short band.
 */
const HERO_TINT_FADE_STOPS: readonly [tintShare: number, at: number][] = [
	[100, 0],
	[96, 0.08],
	[88, 0.17],
	[77, 0.27],
	[64, 0.38],
	[50, 0.49],
	[37, 0.6],
	[25, 0.71],
	[14, 0.82],
	[6, 0.91],
	[0, 1],
];

/** Solid tint down to `fadeStartPx`, then the eased fade into the card at 100%. */
function listingDetailHeroTintGradient(
	tint: string,
	fadeStartPx: number,
): string {
	const stops = HERO_TINT_FADE_STOPS.map(([share, at]) => {
		const color =
			share === 100
				? tint
				: share === 0
					? "var(--card)"
					: `color-mix(in oklab, ${tint} ${share}%, var(--card))`;
		return `${color} calc(${fadeStartPx}px + (100% - ${fadeStartPx}px) * ${at})`;
	});
	return `linear-gradient(180deg, ${tint} 0%, ${stops.join(", ")})`;
}

/** A color that is already known, or one sampled from the image. */
function useListingTintColor(
	color: string | null | undefined,
	imageUrl: string | null,
): string | null {
	const sampled = useSearchDialogPeoplePortraitScrimColor(
		color ? null : imageUrl,
	);
	return color ?? sampled;
}

/**
 * Solid color sampled from the hero art, painted from the top of the detail
 * card down to the foot of the hero content, then fading into the card all the
 * way to the bottom of the page. The backdrop dissolves into it, so the art
 * melts into its own color and the color thins out as you scroll.
 * Fades in once the color is known (instantly under reduced motion).
 */
export function ListingDetailHeroTint({
	imageUrl = null,
	color,
	endRef,
	className,
}: {
	/** Image to sample: the title poster (or the first hero still). */
	imageUrl?: string | null;
	/** Use this CSS color and sample nothing (a patron's profile accent). */
	color?: string | null;
	/** Hero content: the fade begins just above its bottom edge. */
	endRef: RefObject<HTMLElement | null>;
	className?: string;
}) {
	const rgb = useListingTintColor(color, imageUrl);
	// Callback ref: the effect re-runs once the layer is really in the DOM.
	const [layer, setLayer] = useState<HTMLDivElement | null>(null);
	const [heroEndPx, setHeroEndPx] = useState<number | null>(null);

	useLayoutEffect(() => {
		const parent = layer?.parentElement;
		if (!parent) return;

		let frame = 0;
		let retries = 0;
		let observedEnd: HTMLElement | null = null;
		// The hero can attach after this layer, so look it up on every pass
		// and retry on the next frame until it exists.
		const measure = () => {
			const end = endRef.current;
			if (!end) {
				// Give up after ~1s; the parent's resize observer tries again.
				if (retries < 60) {
					retries += 1;
					frame = window.requestAnimationFrame(measure);
				}
				return;
			}
			if (observedEnd !== end) {
				observedEnd = end;
				observer.observe(end);
			}
			const next = Math.max(
				0,
				Math.round(
					end.getBoundingClientRect().bottom -
						parent.getBoundingClientRect().top,
				),
			);
			setHeroEndPx((prev) => (prev === next ? prev : next));
		};
		const observer = new ResizeObserver(measure);
		observer.observe(parent);
		measure();
		return () => {
			window.cancelAnimationFrame(frame);
			observer.disconnect();
		};
	}, [layer, endRef]);

	const tint = listingDetailHeroTintColor(rgb);

	// Shared with the backdrop's lower scrim so the title sits on the same color.
	useEffect(() => {
		const parent = layer?.parentElement;
		if (!parent || !rgb) return;
		parent.style.setProperty("--detail-hero-tint", tint);
		return () => {
			parent.style.removeProperty("--detail-hero-tint");
		};
	}, [layer, rgb, tint]);
	const style = {
		// Covers the whole detail card; the fade runs from the hero to the bottom.
		backgroundImage: listingDetailHeroTintGradient(
			tint,
			Math.max(0, (heroEndPx ?? 0) - HERO_TINT_FADE_LEAD_PX),
		),
	} as CSSProperties;

	return (
		<div
			ref={setLayer}
			aria-hidden
			className={cn(
				"pointer-events-none absolute inset-0 z-0 rounded-[inherit]",
				// A known color shows at once; a sampled one arrives late and fades in.
				!color &&
					"transition-opacity duration-700 ease-out motion-reduce:transition-none",
				rgb && heroEndPx != null ? "opacity-100" : "opacity-0",
				className,
			)}
			style={style}
		/>
	);
}

/**
 * Adaptive theme: publishes the title art's sampled color as `--adaptive-seed`
 * (and a lighter `--adaptive-accent`) on <html> while a detail page is open.
 * `html.theme-adaptive` mixes every surface from it; other themes ignore it.
 * Removed on leave, so the shell glides back to neutral. A change waits for a
 * running view transition (the poster morph) to end — see `adaptive-theme-seed`.
 */
export function ListingDetailAdaptiveTheme({
	imageUrl = null,
	color,
}: {
	/** Same image the hero tint samples (the poster), so the color is cached once. */
	imageUrl?: string | null;
	/** Use this CSS color and sample nothing (a patron's profile accent). */
	color?: string | null;
}) {
	const rgb = useListingTintColor(color, imageUrl);

	useEffect(() => {
		if (!rgb) return;
		requestAdaptiveSeed(adaptiveSeedFromArt(rgb));
		return () => requestAdaptiveSeed(null);
	}, [rgb]);

	return null;
}
