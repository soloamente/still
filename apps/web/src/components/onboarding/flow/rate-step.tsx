"use client";

import { ChevronLeftGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronLeftGlyph18";
import { HeartGlyph18 } from "@still/ui/icons/nucleo-ui/HeartGlyph18";
import { MagnifierGlyph18 } from "@still/ui/icons/nucleo-ui/MagnifierGlyph18";
import { cn } from "@still/ui/lib/utils";
import { type ReactNode, useCallback, useRef, useState } from "react";

import { LogRatingHeroSlider } from "@/components/log/log-rating-hero-slider";
import { OnboardingStepHeading } from "@/components/onboarding/flow/onboarding-step-heading";
import { useOnboardingTone } from "@/components/onboarding/flow/onboarding-tone";
import { RatingDeck } from "@/components/onboarding/flow/rating-deck";
import { RatingShelf } from "@/components/onboarding/flow/rating-shelf";
import { OnboardingTitleSearch } from "@/components/onboarding/flow/title-search";
import { useRatingKeys } from "@/components/onboarding/flow/use-rating-keys";
import { useRatingSession } from "@/components/onboarding/flow/use-rating-session";
import { OnboardingPrimaryButton } from "@/components/onboarding/onboarding-form-controls";
import { HoverHint } from "@/components/ui/hover-hint";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { onboardingTasteWords } from "@/lib/onboarding-deck-order";
import {
	isOnboardingRating,
	ONBOARDING_MIN_RATED,
	type OnboardingDecision,
	type OnboardingDeck,
	type OnboardingKind,
	type OnboardingTitle,
} from "@/lib/onboarding-title";

const KIND_PILLS: Record<OnboardingKind, string> = {
	movie: "Films",
	tv: "Shows",
	game: "Games",
};

type RateStepProps = {
	deck: OnboardingDeck;
	kinds: readonly OnboardingKind[];
	decisions: readonly OnboardingDecision[];
	/** With a diary already imported, rating more is optional. */
	hasImported: boolean;
	onDecisions: (next: OnboardingDecision[]) => void;
	onContinue: () => void;
};

function IconButton({
	label,
	hint,
	isPressed,
	disabled,
	onClick,
	children,
}: {
	label: string;
	hint: string;
	isPressed?: boolean;
	disabled?: boolean;
	onClick: () => void;
	children: ReactNode;
}) {
	return (
		<HoverHint label={hint}>
			<button
				aria-label={label}
				aria-pressed={isPressed}
				className="flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-card text-foreground transition-[opacity,transform] duration-200 active:scale-95 disabled:cursor-default disabled:opacity-35"
				disabled={disabled}
				onClick={onClick}
				type="button"
			>
				{children}
			</button>
		</HoverHint>
	);
}

/** One title at a time: score it, or say you haven't seen it. */
export function RateStep({
	deck,
	kinds,
	decisions,
	hasImported,
	onDecisions,
	onContinue,
}: RateStepProps) {
	const [isSearching, setIsSearching] = useState(false);
	const sliderRef = useRef<HTMLDivElement>(null);
	const searchButtonRef = useRef<HTMLButtonElement>(null);
	const session = useRatingSession({ deck, kinds, decisions, onDecisions });
	const { current, answer, decide } = session;
	useOnboardingTone(current?.posterUrl ?? null);

	const rated = decisions.filter(isOnboardingRating);
	const minimum = hasImported ? 0 : ONBOARDING_MIN_RATED;
	const canContinue = rated.length >= minimum;
	const canScore = answer.rating > 0;

	const next = useCallback(() => {
		if (canScore) decide(answer.rating);
	}, [answer.rating, canScore, decide]);
	const skip = useCallback(() => decide(null), [decide]);
	const favorite = () => {
		if (current && current.kind !== "game") {
			session.change({ liked: !answer.liked });
		}
	};

	useRatingKeys(!isSearching, {
		score: (rating) => {
			session.change({ rating });
			// Off whichever button was clicked last, or Enter would press it again.
			sliderRef.current
				?.querySelector<HTMLElement>('[role="slider"]')
				?.focus({ preventScroll: true });
		},
		next,
		skip,
		favorite,
		undo: () => session.undo?.(),
	});

	function closeSearch() {
		setIsSearching(false);
		requestAnimationFrame(() => searchButtonRef.current?.focus());
	}

	if (isSearching) {
		return (
			<OnboardingTitleSearch
				onClose={closeSearch}
				onPick={(title: OnboardingTitle) => {
					session.open(title);
					closeSearch();
				}}
			/>
		);
	}

	return (
		<div className="flex flex-1 flex-col items-center gap-3 sm:gap-5">
			<div className="sr-only">
				<OnboardingStepHeading title="Rate what you know" />
			</div>
			<div className="flex w-full items-center justify-center gap-2">
				{kinds.length > 1 ? (
					<SegmentedPillToolbar
						aria-label="What to rate"
						className="bg-card"
						indicatorClassName="bg-background"
						layoutId="onboarding-kind"
						optionClassName="max-sm:px-3"
						onChange={session.setFilter}
						options={[
							{ id: "all" as const, label: "All" },
							...kinds.map((kind) => ({ id: kind, label: KIND_PILLS[kind] })),
						]}
						value={session.filter}
					/>
				) : null}
				<button
					aria-label="Search for a title"
					className={cn(
						"flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-card font-medium text-foreground text-sm",
						kinds.length > 1 ? "w-11" : "px-5",
					)}
					onClick={() => setIsSearching(true)}
					ref={searchButtonRef}
					type="button"
				>
					<MagnifierGlyph18 aria-hidden className="size-4.5" />
					{kinds.length > 1 ? null : "Search"}
				</button>
			</div>

			{current ? (
				<>
					<RatingDeck
						exit={session.exit}
						frontRef={session.cardRef}
						onSwipeLeft={skip}
						onSwipeRight={next}
						titles={session.visible}
					/>
					<div className="flex w-full max-w-sm flex-col items-center gap-3">
						<div aria-live="polite" className="text-center">
							<p className="line-clamp-1 font-semibold text-foreground text-xl tracking-tight">
								{current.title}
							</p>
							<p className="text-muted-foreground text-sm tabular-nums">
								{current.year ?? " "}
							</p>
						</div>
						<div className="w-full" ref={sliderRef}>
							<LogRatingHeroSlider
								ariaLabel={`Your score for ${current.title}`}
								isUnrated={!canScore}
								onChange={(rating) => session.change({ rating })}
								showEndLabels={false}
								value={answer.rating}
							/>
						</div>
						<div className="flex w-full items-center justify-center gap-2">
							<IconButton
								disabled={!session.undo}
								hint="Previous title"
								label="Previous title"
								onClick={() => session.undo?.()}
							>
								<ChevronLeftGlyph18 aria-hidden className="size-4.5" />
							</IconButton>
							{current.kind === "game" ? null : (
								<IconButton
									hint={answer.liked ? "Remove favorite" : "Favorite"}
									isPressed={answer.liked}
									label="Favorite"
									onClick={favorite}
								>
									<HeartGlyph18
										aria-hidden
										className={cn(
											"size-4.5 transition-colors duration-200",
											answer.liked ? "text-red-500" : "text-foreground/45",
										)}
									/>
								</IconButton>
							)}
							<button
								className="h-12 min-w-0 flex-1 cursor-pointer whitespace-nowrap rounded-full bg-card px-3 font-medium text-foreground text-sm transition-transform duration-200 active:scale-[0.98]"
								onClick={skip}
								type="button"
							>
								{current.kind === "game"
									? "Haven't played it"
									: "Haven't seen it"}
							</button>
							<button
								className="h-12 w-20 shrink-0 cursor-pointer rounded-full bg-foreground/16 font-semibold text-foreground text-sm transition-[opacity,transform] duration-200 active:scale-[0.98] aria-disabled:cursor-default aria-disabled:opacity-35"
								// Not `disabled`: that would drop focus after every title.
								aria-disabled={!canScore}
								onClick={next}
								type="button"
							>
								Next
							</button>
						</div>
					</div>
				</>
			) : (
				<div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
					<p className="font-semibold text-foreground text-xl">
						That's every title here
					</p>
					<p className="text-muted-foreground">
						{canContinue
							? "Search for more, or continue."
							: "Search for a few you know."}
					</p>
				</div>
			)}

			<div className="mt-auto flex w-full max-w-lg flex-col items-center gap-2">
				<TasteLine decisions={decisions} />
				<div className="flex w-full items-center justify-between gap-2">
					<RatingShelf
						landingRef={session.landingRef}
						minimum={ONBOARDING_MIN_RATED}
						onReopen={(rating) => session.open(rating.title)}
						ratings={rated.filter((entry) => entry.title !== current)}
					/>
					<OnboardingPrimaryButton
						className="h-12 min-w-24 shrink-0 tabular-nums sm:min-w-40"
						disabled={!canContinue}
						onClick={onContinue}
					>
						{canContinue
							? "Continue"
							: `${rated.length} of ${ONBOARDING_MIN_RATED}`}
					</OnboardingPrimaryButton>
				</div>
			</div>
		</div>
	);
}

/** What the scores say so far, and until then, how to score by keyboard. */
function TasteLine({
	decisions,
}: {
	decisions: readonly OnboardingDecision[];
}) {
	const words = onboardingTasteWords(decisions);
	return (
		<p
			aria-live="polite"
			className="min-h-5 text-center text-muted-foreground text-sm"
		>
			{words ? (
				<>
					You seem to like{" "}
					<span className="font-medium text-foreground">{words}</span>
				</>
			) : (
				<span className="hidden [@media(hover:hover)_and_(pointer:fine)]:inline">
					1 to 9 to score, 0 for 10. Enter for next, S to skip.
				</span>
			)}
		</p>
	);
}
