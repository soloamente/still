"use client";

import { TooltipProvider } from "@still/ui/components/tooltip";
import { useReducedMotion } from "motion/react";
import {
	type CSSProperties,
	type ReactNode,
	type RefObject,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";

import {
	SuggestionCard,
	useSuggestionArtColor,
} from "@/components/home/suggestion-card";
import { SuggestionCircle } from "@/components/home/suggestion-circle";
import {
	adaptiveSeedFromArt,
	requestAdaptiveSeed,
} from "@/lib/adaptive-theme-seed";
import { readSaveData } from "@/lib/game-hero-clips";
import { heroCardTone, suggestionToneStyle } from "@/lib/hero-card-tone";
import { fetchCircleReactions } from "@/lib/suggestion-extras";
import {
	nearbySuggestionIds,
	type SuggestionItem,
} from "@/lib/suggestion-item";
import { useLoadedById } from "@/lib/use-loaded-by-id";
import { useSoftwareGpuRendering } from "@/lib/use-software-gpu-rendering";
import { useSuggestionRow } from "@/lib/use-suggestion-row";

import "@/components/home/suggestion-cards.css";

/** Cards either side of the centre that load their art. */
const MEDIA_REACH_AT_REST = 1;
const MEDIA_REACH_ONCE_MOVED = 2;

/** One number per title: `/home` swaps films for shows in place, and their ids overlap. */
function circleKey({ media, id }: SuggestionItem["listing"]): number {
	return media === "tv" ? -id : id;
}

/** More than half the row is on screen, in a tab the patron is looking at. */
function useRowInView(ref: RefObject<HTMLElement | null>): boolean {
	const [inView, setInView] = useState(false);
	const [tabVisible, setTabVisible] = useState(true);
	useEffect(() => {
		const element = ref.current;
		if (!element) return;
		const observer = new IntersectionObserver(
			([entry]) => setInView(Boolean(entry?.isIntersecting)),
			{ threshold: 0.5 },
		);
		observer.observe(element);
		const onVisibility = () => setTabVisible(!document.hidden);
		onVisibility();
		document.addEventListener("visibilitychange", onVisibility);
		return () => {
			observer.disconnect();
			document.removeEventListener("visibilitychange", onVisibility);
		};
	}, [ref]);
	return inView && tabVisible;
}

/** Lends the current card's colour to the header while any of the row is on screen. */
function useHeaderTone(
	ref: RefObject<HTMLElement | null>,
	enabled: boolean,
	tone: string | null,
): void {
	useEffect(() => {
		const element = ref.current;
		if (!enabled || !element) return;
		const root = document.documentElement;
		const observer = new IntersectionObserver(([entry]) => {
			root.dataset.suggestionTint = entry?.isIntersecting ? "on" : "away";
		});
		observer.observe(element);
		return () => {
			observer.disconnect();
			delete root.dataset.suggestionTint;
		};
	}, [enabled, ref]);

	useEffect(() => {
		// No colour yet (art still loading): keep the last one instead of flashing.
		if (!enabled || !tone) return;
		document.documentElement.style.setProperty("--suggestion-tone", tone);
	}, [enabled, tone]);
}

/**
 * With the Adaptive theme the whole page follows the card the row rests on:
 * panels, cards, buttons and accent all mix from this seed. Other themes keep
 * their own palette, as on detail pages. Not updated mid-scroll, because the
 * glide restyles the whole document.
 */
function useAdaptivePageColor(enabled: boolean, artColor: string | null): void {
	useEffect(() => {
		if (!enabled || !artColor) return;
		requestAdaptiveSeed(adaptiveSeedFromArt(artColor), { sweep: false });
	}, [artColor, enabled]);

	useEffect(() => {
		if (!enabled) return;
		return () => requestAdaptiveSeed(null);
	}, [enabled]);
}

/**
 * Suggestions as a row of large cards, on Films, Shows, Games and Saved. The
 * centred card is the widest one and the only one that plays its trailer; its
 * colour tints the top of the page. Each page's hero owns its queue and actions.
 */
export function SuggestionCards({
	items,
	order,
	activeId,
	isOpen = true,
	label,
	patronMoved,
	finishedId = null,
	renderEyebrow,
	renderActions,
	status = null,
	onSettle,
	onOpen,
}: {
	items: readonly SuggestionItem[];
	order: readonly number[];
	activeId: number;
	/** `false` while the row is mounted but out of sight: no trailer, no page colour. */
	isOpen?: boolean;
	label: string;
	patronMoved: boolean;
	/** Card showing the after-watching step, if any. */
	finishedId?: number | null;
	renderEyebrow: (id: number) => ReactNode;
	renderActions: (item: SuggestionItem) => ReactNode;
	/** Shown on the finished card in place of its facts. */
	status?: ReactNode;
	onSettle: (id: number) => void;
	onOpen?: (id: number) => void;
}) {
	const railRef = useRef<HTMLDivElement>(null);
	const reduceMotion = useReducedMotion() ?? false;
	const softwareGpu = useSoftwareGpuRendering();
	const [saveData, setSaveData] = useState(false);
	useEffect(() => setSaveData(readSaveData()), []);

	const inView = useRowInView(railRef);

	const { nearestId, goToId, onKeyDown, onClickCapture } = useSuggestionRow({
		railRef,
		order,
		activeId,
		patronMoved,
		reduceMotion,
		onSettle,
	});

	const itemById = useMemo(
		() => new Map(items.map((item) => [item.id, item])),
		[items],
	);
	const listingByCircleKey = new Map(
		nearbySuggestionIds(order, activeId, 1).flatMap((id) => {
			const listing = itemById.get(id)?.listing;
			return listing ? [[circleKey(listing), listing] as const] : [];
		}),
	);
	const circles = useLoadedById([...listingByCircleKey.keys()], async (key) => {
		const listing = listingByCircleKey.get(key);
		return listing ? fetchCircleReactions(listing) : [];
	});
	const nearestIndex = Math.max(0, order.indexOf(nearestId ?? activeId));
	const reach =
		patronMoved || nearestId !== activeId
			? MEDIA_REACH_ONCE_MOVED
			: MEDIA_REACH_AT_REST;
	const tone = heroCardTone(
		useSuggestionArtColor(
			itemById.get(order[nearestIndex] ?? activeId) ?? null,
		),
	);
	/** Position in the server's HTML, before the row can be scrolled. */
	const [start] = useState(() => Math.max(0, order.indexOf(activeId)));

	useHeaderTone(railRef, isOpen, tone);
	useAdaptivePageColor(
		isOpen,
		useSuggestionArtColor(itemById.get(activeId) ?? null),
	);

	return (
		<TooltipProvider>
			<section
				aria-label={label}
				aria-roledescription="carousel"
				className="suggestion-row"
				onKeyDown={onKeyDown}
				onClickCapture={onClickCapture}
				style={suggestionToneStyle(tone)}
			>
				<div aria-hidden className="suggestion-tint" />
				{/* biome-ignore lint/a11y/useSemanticElements: a fieldset is for form controls. */}
				<div
					ref={railRef}
					className="suggestion-rail focus-visible:outline-2 focus-visible:outline-foreground focus-visible:-outline-offset-2"
					data-lenis-prevent-horizontal
					// biome-ignore lint/a11y/noNoninteractiveTabindex: the row scrolls with the arrow keys.
					tabIndex={0}
					role="group"
					aria-label={`${label}. Use the left and right arrow keys.`}
					style={{ "--start": start } as CSSProperties}
				>
					<div className="suggestion-track">
						{order.map((id, index) => {
							const item = itemById.get(id);
							if (!item) return null;
							const isCurrent = id === activeId && id === nearestId;
							return (
								<div
									key={id}
									data-suggestion-slot=""
									className="suggestion-slot"
									style={
										{
											"--near-start": index === start ? 1 : 0,
											"--away-start": Math.sign(index - start),
										} as CSSProperties
									}
								>
									<SuggestionCard
										item={item}
										eyebrow={renderEyebrow(id)}
										circle={
											<SuggestionCircle
												reactions={circles.get(circleKey(item.listing)) ?? []}
												media={item.listing.media}
											/>
										}
										isCurrent={isCurrent}
										isFinished={id === finishedId}
										status={id === finishedId ? status : null}
										hasMedia={Math.abs(index - nearestIndex) <= reach}
										playTrailer={
											isCurrent &&
											isOpen &&
											inView &&
											!reduceMotion &&
											!softwareGpu &&
											!saveData
										}
										onOpen={() => onOpen?.(id)}
										onSelect={() => goToId(id)}
									>
										{renderActions(item)}
									</SuggestionCard>
								</div>
							);
						})}
					</div>
				</div>
			</section>
		</TooltipProvider>
	);
}
