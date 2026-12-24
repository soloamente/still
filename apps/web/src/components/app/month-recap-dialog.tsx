"use client";

import { cn } from "@still/ui/lib/utils";
import { ChevronLeft } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MonthRecapBarPodium } from "@/components/app/month-recap-bar-podium";
import { PatronPortraitAvatar } from "@/components/profile/patron-portrait-avatar";
import { APP_MODAL_OVERLAY_CLASS } from "@/lib/app-modal-layer";
import { DETAIL_MOTION_PRESSABLE_CLASS } from "@/lib/detail-action-motion";
import type {
	MonthRecapCategory,
	MonthRecapCategoryId,
	MonthRecapPayload,
} from "@/lib/month-recap-types";
import { inferAnimatedFromProfileUrl } from "@/lib/profile-media";
import { useLockDrawerScroll } from "@/lib/use-lock-drawer-scroll";
import {
	introSettleMs,
	isTypingTarget,
	StackCard,
	stackPeekPx,
} from "./card-stack";
import { WHATS_NEW_STACK_TUNING } from "./whats-new-stack-tuning";

/** Same scrim as What's New: app modal layer, plain fade, no blur. */
const OVERLAY_CLASS = cn(
	APP_MODAL_OVERLAY_CLASS,
	"place-items-center px-3 py-6 backdrop-blur-none sm:px-6",
);

const pillButtonClass = cn(
	"inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 font-medium text-sm outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-foreground/60",
	DETAIL_MOTION_PRESSABLE_CLASS,
);
const secondaryButtonClass = cn(
	pillButtonClass,
	"bg-background text-foreground [@media(hover:hover)]:hover:bg-background/70",
);
const primaryButtonClass = cn(
	pillButtonClass,
	"bg-foreground text-background [@media(hover:hover)]:hover:bg-foreground/90",
);

const CATEGORY_PILL: Record<MonthRecapCategoryId, string> = {
	films: "Movies",
	tv: "Shows",
	episodes: "Episodes",
	games: "Games",
	reviews: "Reviews",
};

const WINNER_ACHIEVEMENT: Record<MonthRecapCategoryId, string> = {
	films: "logged the most films",
	tv: "logged the most TV",
	episodes: "watched the most episodes",
	games: "finished the most games",
	reviews: "published the most reviews",
};

function countNounFor(
	categoryId: MonthRecapCategoryId,
): (count: number) => string {
	return (count) => {
		const plural = count === 1 ? "" : "s";
		if (categoryId === "films") return `film${plural}`;
		if (categoryId === "tv") return `show${plural}`;
		if (categoryId === "episodes") return `episode${plural}`;
		if (categoryId === "games") return `game${plural}`;
		return `review${plural}`;
	};
}

function MutedPill({ children }: { children: string }) {
	return (
		<span className="inline-flex h-8 shrink-0 items-center rounded-full bg-background px-3.5 font-medium text-muted-foreground text-xs tabular-nums">
			{children}
		</span>
	);
}

/** One recap card — Figma "Community Highlights": pills + title, bar podium, winner + nav. */
function RecapCardBody({
	category,
	monthLabel,
	index,
	count,
	isFront,
	titleId,
	descriptionId,
	onBack,
	onNext,
	onClose,
}: {
	category: MonthRecapCategory;
	monthLabel: string;
	index: number;
	count: number;
	isFront: boolean;
	titleId?: string;
	descriptionId?: string;
	onBack: () => void;
	onNext: () => void;
	onClose: () => void;
}) {
	const winner = [...category.entries].sort((a, b) => a.rank - b.rank)[0];
	const isLast = index === count - 1;

	return (
		<>
			<header className="flex items-center justify-between gap-3 px-2 pt-1">
				<div className="flex min-w-0 items-center gap-3">
					<MutedPill>{CATEGORY_PILL[category.id]}</MutedPill>
					<h2
						id={titleId}
						className="truncate font-semibold text-foreground text-lg tracking-tight sm:text-xl"
					>
						Community Highlights
					</h2>
				</div>
				<div className="flex shrink-0 items-center gap-2">
					{/* The footer byline names the month too — drop the pill when space is tight. */}
					<span className="hidden sm:contents">
						<MutedPill>{monthLabel}</MutedPill>
					</span>
				</div>
			</header>

			<div className="overflow-hidden rounded-[1.5rem] bg-background px-2 pt-6 sm:px-4">
				<MonthRecapBarPodium
					entries={category.entries}
					isFront={isFront}
					countNoun={countNounFor(category.id)}
					label={category.title}
				/>
			</div>

			<footer className="flex items-center justify-between gap-3 px-2 pb-1">
				<div className="flex min-w-0 items-center gap-3">
					{winner ? (
						<Link
							href={`/profile/${winner.handle}`}
							onClick={onClose}
							className={cn(
								"inline-flex min-w-0 shrink-0 items-center gap-2 rounded-full bg-background p-1 pr-4 outline-none focus-visible:ring-2 focus-visible:ring-foreground/60 [@media(hover:hover)]:hover:bg-background/70",
								DETAIL_MOTION_PRESSABLE_CLASS,
							)}
						>
							<PatronPortraitAvatar
								handle={winner.handle}
								avatarUrl={winner.image}
								name={winner.displayName?.trim() || winner.handle}
								className="size-8 shrink-0 rounded-full object-cover font-medium text-foreground text-xs"
								width={32}
								height={32}
								isAnimated={inferAnimatedFromProfileUrl(
									winner.image,
									winner.avatarIsAnimated,
								)}
							/>
							<span className="truncate font-medium text-base text-foreground">
								{winner.displayName?.trim() || winner.handle}
							</span>
							<span className="hidden truncate text-muted-foreground text-sm sm:inline">
								@{winner.handle}
							</span>
						</Link>
					) : null}
					<p
						id={descriptionId}
						className="hidden min-w-0 truncate text-muted-foreground text-sm md:block"
					>
						{WINNER_ACHIEVEMENT[category.id]} in {monthLabel}.
					</p>
				</div>
				<div className="flex shrink-0 items-center gap-2">
					{index > 0 ? (
						<button
							type="button"
							className={secondaryButtonClass}
							onClick={onBack}
						>
							<ChevronLeft className="size-4" aria-hidden />
							Back
						</button>
					) : null}
					<button
						type="button"
						className={primaryButtonClass}
						onClick={isLast ? onClose : onNext}
						data-card-stack-primary
					>
						{isLast ? "Got it" : "Next"}
					</button>
				</div>
			</footer>
		</>
	);
}

/**
 * One-time per month Community highlights — one stacked card per category
 * (films, TV, reviews), dealt and stepped with the What's New stack motion.
 */
export function MonthRecapDialog({
	open,
	payload,
	onDismiss,
}: {
	open: boolean;
	payload: MonthRecapPayload;
	onDismiss: () => void;
}) {
	const reduceMotion = useReducedMotion() ?? false;
	const titleId = useId();
	const descriptionId = useId();
	const [mounted, setMounted] = useState(false);
	const [active, setActive] = useState(0);
	const [intro, setIntro] = useState(true);
	const stackRef = useRef<HTMLDivElement>(null);
	const tuning = WHATS_NEW_STACK_TUNING;

	const categories = payload.categories;
	const cardCount = categories.length;
	const lastIndex = Math.max(cardCount - 1, 0);
	const stackTopPx = Math.ceil(stackPeekPx(lastIndex, tuning)) + 4;

	useEffect(() => {
		setMounted(true);
	}, []);

	// Pause Lenis and lock the page — `body` overflow alone does not stop smooth scroll.
	useLockDrawerScroll(open);

	useEffect(() => {
		if (!open) return;
		setActive(0);
		setIntro(true);
		const id = window.setTimeout(
			() => setIntro(false),
			introSettleMs(cardCount, tuning),
		);
		return () => {
			window.clearTimeout(id);
			// Re-arm the intro stagger before the next open mounts the cards.
			setIntro(true);
		};
	}, [open, cardCount]);

	const goNext = useCallback(
		() => setActive((i) => Math.min(i + 1, lastIndex)),
		[lastIndex],
	);
	const goBack = useCallback(() => setActive((i) => Math.max(i - 1, 0)), []);

	useEffect(() => {
		if (!open) return;
		const onKey = (e: KeyboardEvent) => {
			if (isTypingTarget(e.target)) return;
			if (e.key === "Escape") onDismiss();
			else if (e.key === "ArrowRight") goNext();
			else if (e.key === "ArrowLeft") goBack();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [open, onDismiss, goNext, goBack]);

	// Keyboard focus follows the front card's primary action.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `active` re-runs this so focus follows the new front card
	useEffect(() => {
		if (!open) return;
		const id = window.setTimeout(
			() => {
				stackRef.current
					?.querySelector<HTMLElement>(
						"[data-card-stack-front] [data-card-stack-primary]",
					)
					// Programmatic focus shouldn't paint the keyboard ring on open.
					?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
			},
			intro ? introSettleMs(cardCount, tuning) : 60,
		);
		return () => window.clearTimeout(id);
	}, [open, active, intro, cardCount]);

	if (!mounted || cardCount === 0) return null;

	return createPortal(
		<AnimatePresence>
			{open ? (
				<motion.div
					key="month-recap-overlay"
					className={OVERLAY_CLASS}
					style={{
						backgroundColor: `rgb(0 0 0 / ${tuning.stack.overlayOpacity})`,
					}}
					initial={{ opacity: 0 }}
					animate={{
						opacity: 1,
						transition: { duration: tuning.intro.overlayFade, ease: "easeOut" },
					}}
					exit={{
						opacity: 0,
						transition: {
							duration: tuning.intro.overlayFade,
							ease: "easeIn",
							// Fade the overlay once the last card has left.
							delay: reduceMotion
								? 0
								: (cardCount - 1) * tuning.close.stagger + 0.12,
						},
					}}
					onClick={onDismiss}
				>
					{/* biome-ignore lint/a11y/useKeyWithClickEvents: click only stops backdrop dismiss; keys handled on window */}
					<div
						ref={stackRef}
						role="dialog"
						aria-modal="true"
						aria-labelledby={titleId}
						aria-describedby={descriptionId}
						className="grid w-full max-w-3xl font-sans"
						style={{
							paddingTop: stackTopPx,
							perspective: tuning.stack.perspective,
							perspectiveOrigin: `50% ${stackTopPx - tuning.stack.vanishAbove}px`,
						}}
						onClick={(e) => e.stopPropagation()}
					>
						{categories.map((category, index) => {
							const isFront = index === active;
							return (
								<StackCard
									key={category.id}
									depth={index - active}
									cardCount={cardCount}
									intro={intro}
									reduceMotion={reduceMotion}
									tuning={tuning}
									contentClassName="flex min-h-0 flex-1 flex-col gap-2.5"
								>
									<RecapCardBody
										category={category}
										monthLabel={payload.monthLabel}
										index={index}
										count={cardCount}
										isFront={isFront && !intro}
										titleId={isFront ? titleId : undefined}
										descriptionId={isFront ? descriptionId : undefined}
										onBack={goBack}
										onNext={goNext}
										onClose={onDismiss}
									/>
								</StackCard>
							);
						})}
					</div>
				</motion.div>
			) : null}
		</AnimatePresence>,
		document.body,
	);
}
