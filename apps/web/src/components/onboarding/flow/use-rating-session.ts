"use client";

import { useCallback, useRef, useState } from "react";

import type { DeckExit } from "@/components/onboarding/flow/rating-deck";
import {
	bringToFront,
	buildOnboardingQueue,
	filterOnboardingQueue,
	lastDecisionOffDeck,
	recordDecision,
	reorderOnboardingQueue,
} from "@/lib/onboarding-deck-order";
import {
	type OnboardingDecision,
	type OnboardingDeck,
	type OnboardingKind,
	type OnboardingTitle,
	onboardingTitleKey,
} from "@/lib/onboarding-title";

const ON_SCREEN = 3;
const UNSCORED = { rating: 0, liked: false };

function answerFor(
	title: OnboardingTitle | undefined,
	decisions: readonly OnboardingDecision[],
) {
	if (!title) return UNSCORED;
	const key = onboardingTitleKey(title);
	const saved = decisions.find((d) => onboardingTitleKey(d.title) === key);
	return saved ? { rating: saved.rating ?? 0, liked: saved.liked } : UNSCORED;
}

/** From the front card to the shelf, as a transform on the card. */
function measureFlight(
	card: HTMLElement | null,
	landing: HTMLElement | null,
	restX: number,
) {
	if (!card || !landing) return null;
	const from = card.getBoundingClientRect();
	const to = landing.getBoundingClientRect();
	return {
		x: restX + to.left + to.width / 2 - (from.left + from.width / 2),
		y: to.top + to.height / 2 - (from.top + from.height / 2),
		scale: to.width / card.offsetWidth,
	};
}

/** The deck's state: what is on it, the score being set, and how cards leave. */
export function useRatingSession({
	deck,
	kinds,
	decisions,
	onDecisions,
}: {
	deck: OnboardingDeck;
	kinds: readonly OnboardingKind[];
	decisions: readonly OnboardingDecision[];
	onDecisions: (next: OnboardingDecision[]) => void;
}) {
	const [queue, setQueue] = useState(() =>
		reorderOnboardingQueue(
			buildOnboardingQueue(deck, kinds, decisions),
			decisions,
			new Set(),
		),
	);
	const [filter, setFilter] = useState<OnboardingKind | "all">("all");
	const [exit, setExit] = useState<DeckExit>({ kind: "unseen" });
	const [edit, setEdit] = useState<{
		key: string;
		rating: number;
		liked: boolean;
	} | null>(null);
	const cardRef = useRef<HTMLDivElement>(null);
	const landingRef = useRef<HTMLDivElement>(null);

	const visible = filterOnboardingQueue(queue, filter).slice(0, ON_SCREEN);
	const current = visible[0];
	const currentKey = current ? onboardingTitleKey(current) : null;
	const answer =
		edit && edit.key === currentKey ? edit : answerFor(current, decisions);

	const change = useCallback(
		(next: Partial<{ rating: number; liked: boolean }>) => {
			if (!currentKey) return;
			setEdit({
				key: currentKey,
				rating: answer.rating,
				liked: answer.liked,
				...next,
			});
		},
		[answer.liked, answer.rating, currentKey],
	);

	const decide = useCallback(
		(rating: number | null) => {
			if (!current) return;
			const next = recordDecision(decisions, {
				title: current,
				rating,
				liked: rating != null && answer.liked,
			});
			const card = cardRef.current;
			const dragged = card
				? new DOMMatrix(getComputedStyle(card).transform)
				: null;
			setExit(
				rating == null
					? { kind: "unseen" }
					: {
							kind: "scored",
							flight: measureFlight(
								card,
								landingRef.current,
								dragged?.m41 ?? 0,
							),
						},
			);
			const pinned = new Set(visible.map(onboardingTitleKey));
			setQueue((titles) =>
				reorderOnboardingQueue(
					titles.filter((title) => title !== current),
					next,
					pinned,
				),
			);
			setEdit(null);
			onDecisions(next);
		},
		[answer.liked, current, decisions, onDecisions, visible],
	);

	const open = useCallback((title: OnboardingTitle) => {
		setExit({ kind: "back" });
		setEdit(null);
		setFilter((kind) => (kind === "all" || kind === title.kind ? kind : "all"));
		setQueue((titles) => bringToFront(titles, title));
	}, []);

	const previous = lastDecisionOffDeck(decisions, queue);

	return {
		visible,
		current,
		currentKey,
		answer,
		exit,
		filter,
		setFilter,
		cardRef,
		landingRef,
		change,
		decide,
		open,
		undo: previous ? () => open(previous.title) : null,
	};
}
