"use client";

import { useReducedMotion } from "motion/react";
import Link from "next/link";
import {
	type CSSProperties,
	type KeyboardEvent,
	type MouseEvent,
	useRef,
	useState,
} from "react";

import { suggestionToneStyle } from "@/lib/hero-card-tone";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";
import { useSuggestionRow } from "@/lib/use-suggestion-row";

import { LANDING_TOP_CARDS, type LandingTopCard } from "./landing-content";

import "@/components/home/suggestion-cards.css";
import "./landing-top-row.css";

const CARDS: readonly LandingTopCard[] = LANDING_TOP_CARDS.items;
/** The same cards three times over, so there is always one on either side. */
const SETS = 3;
const SLOTS = Array.from({ length: CARDS.length * SETS }, (_, slot) => slot);
/** The slot in the middle set showing the same card. */
const homeSlot = (slot: number) => CARDS.length + (slot % CARDS.length);
const START = homeSlot(
	Math.max(
		0,
		CARDS.findIndex((card) => card.id === LANDING_TOP_CARDS.startId),
	),
);

/**
 * Movies, shows, anime and games in the app's own card row: swipe, drag, use the
 * arrow keys or click a side card. The colour behind the page follows the
 * centred card. Nothing moves until the visitor moves it.
 *
 * The row has no end: whenever it comes to rest outside the middle set it jumps
 * one whole set back, onto the identical card, so nothing is seen to move.
 */
export function LandingTopRow() {
	const railRef = useRef<HTMLDivElement>(null);
	const reduceMotion = useReducedMotion() ?? false;
	const [activeSlot, setActiveSlot] = useState(START);
	const [hasMoved, setHasMoved] = useState(false);
	const { nearestId, goToId, onKeyDown, onClickCapture } = useSuggestionRow({
		railRef,
		order: SLOTS,
		activeId: activeSlot,
		patronMoved: hasMoved,
		reduceMotion,
		onSettle: (slot) => {
			const home = homeSlot(slot);
			setHasMoved(true);
			setActiveSlot(home);
			const slots = railRef.current?.querySelectorAll<HTMLElement>(
				"[data-suggestion-slot]",
			);
			const from = slots?.[slot];
			const to = slots?.[home];
			if (!railRef.current || !from || !to || from === to) return;
			railRef.current.scrollLeft += to.offsetLeft - from.offsetLeft;
		},
	});
	const currentSlot = nearestId ?? activeSlot;
	const current = CARDS[currentSlot % CARDS.length];

	// A held arrow key would outrun the jump back and show the end of the row.
	const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
		const isArrow = event.key === "ArrowLeft" || event.key === "ArrowRight";
		if (event.repeat && isArrow) {
			event.preventDefault();
			return;
		}
		onKeyDown(event);
	};

	return (
		<section
			aria-label={LANDING_TOP_CARDS.label}
			aria-roledescription="carousel"
			className="suggestion-row landing-top-row"
			onKeyDown={handleKeyDown}
			onClickCapture={onClickCapture}
			style={suggestionToneStyle(current?.tone ?? null)}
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
				aria-label={`${LANDING_TOP_CARDS.label}. Use the left and right arrow keys.`}
				style={{ "--start": START } as CSSProperties}
			>
				<div className="suggestion-track">
					{SLOTS.map((slot) => {
						const card = CARDS[slot % CARDS.length];
						if (!card) return null;
						const isRepeat = slot !== homeSlot(slot);
						return (
							<div
								key={slot}
								data-suggestion-slot=""
								aria-hidden={isRepeat || undefined}
								className="suggestion-slot"
								style={
									{
										"--near-start": slot === START ? 1 : 0,
										"--away-start": Math.sign(slot - START),
									} as CSSProperties
								}
							>
								<TopCard
									card={card}
									isCurrent={slot === currentSlot}
									isRepeat={isRepeat}
									isFirstShown={slot === START}
									onSelect={() => goToId(slot)}
								/>
							</div>
						);
					})}
				</div>
			</div>
		</section>
	);
}

function TopCard({
	card,
	isCurrent,
	isRepeat,
	isFirstShown,
	onSelect,
}: {
	card: LandingTopCard;
	isCurrent: boolean;
	/** Hidden from screen readers, so it must not take focus either. */
	isRepeat: boolean;
	isFirstShown: boolean;
	onSelect: () => void;
}) {
	const keepFocusOut = isRepeat
		? (event: MouseEvent) => event.preventDefault()
		: undefined;
	return (
		<article
			aria-label={card.title}
			className="suggestion-card"
			style={suggestionToneStyle(card.tone)}
		>
			<div className="suggestion-picture">
				{/* biome-ignore lint/performance/noImgElement: TMDb already serves sized art. */}
				<img
					src={tmdbCorsSrc(card.picture)}
					crossOrigin={tmdbCrossOrigin(card.picture)}
					alt=""
					draggable={false}
					decoding="sync"
					fetchPriority={isFirstShown ? "high" : "low"}
				/>
			</div>
			<div className="suggestion-melt" />
			<div className="suggestion-dim" />
			{isCurrent ? (
				<Link
					href={card.link.href}
					aria-label={card.link.label}
					tabIndex={isRepeat ? -1 : undefined}
					onMouseDown={keepFocusOut}
					draggable={false}
					className="absolute inset-0 z-[3] rounded-(--radius) outline-none focus-visible:ring-4 focus-visible:ring-pure-white focus-visible:ring-inset"
				/>
			) : (
				<button
					type="button"
					tabIndex={-1}
					aria-label={`Show ${card.title}`}
					onMouseDown={keepFocusOut}
					onClick={onSelect}
					className="absolute inset-0 z-[5] cursor-pointer"
				/>
			)}
			<div className="suggestion-copy pointer-events-none absolute inset-x-0 bottom-0 z-[4] flex flex-col items-center gap-3 px-6 pb-6 text-center sm:gap-4 sm:px-[calc(var(--card-w)*0.032)] sm:pb-[calc(var(--card-w)*0.032)]">
				<CardTitle card={card} />
				<p className="font-medium text-pure-white/80 text-sm tabular-nums sm:text-base">
					{[card.kind, ...card.facts].join(" · ")}
				</p>
			</div>
		</article>
	);
}

function CardTitle({ card }: { card: LandingTopCard }) {
	if (!card.logo) {
		return (
			<h2 className="font-semibold text-[clamp(1.75rem,5cqw,4.25rem)] leading-none tracking-[-0.03em]">
				{card.title}
			</h2>
		);
	}
	return (
		<h2 className="w-[min(44%,22rem)]">
			{/* biome-ignore lint/performance/noImgElement: wordmark at its own size. */}
			<img
				src={tmdbCorsSrc(card.logo)}
				crossOrigin={tmdbCrossOrigin(card.logo)}
				alt={card.title}
				draggable={false}
				className="block h-auto max-h-[clamp(3rem,7cqw,7.5rem)] w-full object-contain object-bottom [aspect-ratio:auto_3/1]"
			/>
		</h2>
	);
}
