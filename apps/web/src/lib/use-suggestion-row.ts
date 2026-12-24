"use client";

import {
	type KeyboardEvent,
	type MouseEvent,
	type RefObject,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";

import { useHorizontalRailPointerDrag } from "@/lib/use-horizontal-rail-pointer-drag";

/** No scroll for this long means the row has come to rest. */
const SETTLE_MS = 120;
/** A mouse drag past this share of a card moves on, like a flick. */
const DRAG_STEP_SHARE = 0.12;
const CLOSE_GAP_MS = 380;
const CLOSE_GAP_EASING = "cubic-bezier(0.2, 0.8, 0.2, 1)";

const useIsoLayoutEffect =
	typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Arrow keys belong to these controls, not to the row. */
const ARROW_KEY_OWNERS =
	"input, textarea, select, [role=slider], [role=menu], [role=radiogroup]";

/**
 * Scrolling for the suggestion cards: which card is centred, how open each card
 * is while the row moves, and keeping the patron's card still when others come
 * and go. Card openness goes straight to CSS variables; React only hears about
 * the centred card.
 */
export function useSuggestionRow(args: {
	railRef: RefObject<HTMLDivElement | null>;
	order: readonly number[];
	activeId: number | null;
	patronMoved: boolean;
	reduceMotion: boolean;
	onSettle: (id: number) => void;
}) {
	const { railRef, order, activeId, patronMoved, reduceMotion } = args;
	const [nearestId, setNearestId] = useState<number | null>(activeId);
	const orderRef = useRef(order);
	const activeIdRef = useRef(activeId);
	activeIdRef.current = activeId;
	const onSettleRef = useRef(args.onSettle);
	onSettleRef.current = args.onSettle;
	/** Last painted position, in cards. */
	const positionRef = useRef(0);
	const pitchRef = useRef(1);
	const goalRef = useRef<number | null>(null);
	const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const draggingRef = useRef(false);

	/** The row came to rest: whichever card is centred becomes the current one. */
	const settle = useCallback(() => {
		settleTimerRef.current = null;
		if (draggingRef.current) return;
		goalRef.current = null;
		if (railRef.current) delete railRef.current.dataset.free;
		const id = orderRef.current[Math.round(positionRef.current)];
		if (id != null && id !== activeIdRef.current) onSettleRef.current(id);
	}, [railRef]);

	const slots = useCallback(
		() =>
			Array.from(
				railRef.current?.querySelectorAll<HTMLElement>(
					"[data-suggestion-slot]",
				) ?? [],
			),
		[railRef],
	);

	const paint = useCallback(() => {
		const rail = railRef.current;
		if (!rail) return;
		const items = slots();
		const first = items[0];
		const last = items[items.length - 1];
		if (!first || !last) return;
		pitchRef.current =
			items.length > 1
				? (last.offsetLeft - first.offsetLeft) / (items.length - 1)
				: Math.max(first.offsetWidth, 1);
		const position = rail.scrollLeft / pitchRef.current;
		positionRef.current = position;
		for (const [index, slot] of items.entries()) {
			const card = slot.firstElementChild as HTMLElement | null;
			const away = Math.max(-1, Math.min(1, index - position));
			card?.style.setProperty("--away", away.toFixed(4));
			card?.style.setProperty("--near", (1 - Math.abs(away)).toFixed(4));
		}
		const nearest = Math.max(
			0,
			Math.min(items.length - 1, Math.round(position)),
		);
		setNearestId(orderRef.current[nearest] ?? null);
	}, [railRef, slots]);

	const goTo = useCallback(
		(index: number) => {
			const rail = railRef.current;
			if (!rail) return;
			const goal = Math.max(0, Math.min(orderRef.current.length - 1, index));
			goalRef.current = goal;
			rail.scrollTo({
				left: goal * pitchRef.current,
				behavior: reduceMotion ? "auto" : "smooth",
			});
		},
		[railRef, reduceMotion],
	);

	const goToId = useCallback(
		(id: number) => {
			const index = orderRef.current.indexOf(id);
			if (index >= 0) goTo(index);
		},
		[goTo],
	);

	useIsoLayoutEffect(() => {
		const rail = railRef.current;
		if (!rail || order.length === 0) return;
		const previous = orderRef.current;
		const firstRun = rail.dataset.ready == null;
		orderRef.current = order;
		const target = Math.max(0, order.indexOf(activeIdRef.current ?? -1));
		if (firstRun) {
			rail.dataset.ready = "";
			paint();
			rail.scrollLeft = target * pitchRef.current;
			paint();
			return;
		}
		if (previous === order) return;

		const oldPitch = pitchRef.current;
		const oldPosition = positionRef.current;
		const nearest = Math.round(oldPosition);
		const anchorId = previous[nearest];
		const anchorIndex = anchorId == null ? -1 : order.indexOf(anchorId);
		// The card in view stays in view; only a row nobody touched re-centres.
		const position =
			patronMoved && anchorIndex >= 0
				? anchorIndex + (oldPosition - nearest)
				: target;
		paint();
		rail.scrollLeft = position * pitchRef.current;

		const someoneLeft = previous.some((id) => !order.includes(id));
		// The focused control left with its card: keep the keyboard in the row.
		if (someoneLeft && document.activeElement === document.body) {
			rail.focus({ preventScroll: true });
		}
		if (!someoneLeft || reduceMotion) {
			paint();
			return;
		}
		rail.dataset.closingGap = "";
		paint();
		for (const [index, slot] of slots().entries()) {
			const id = order[index];
			const before = id == null ? -1 : previous.indexOf(id);
			const shift =
				before < 0
					? 0
					: (before - oldPosition) * oldPitch -
						(index - position) * pitchRef.current;
			if (before >= 0 && Math.abs(shift) < 1) continue;
			// The card, not its slot: the browser snaps to where a slot is drawn, so
			// moving slots would drag the scroll position along with them.
			slot.firstElementChild?.animate(
				before < 0
					? [{ opacity: 0 }, { opacity: 1 }]
					: [{ translate: `${shift}px 0` }, { translate: "0 0" }],
				{ duration: CLOSE_GAP_MS, easing: CLOSE_GAP_EASING },
			);
		}
		const timer = setTimeout(() => {
			delete rail.dataset.closingGap;
		}, CLOSE_GAP_MS);
		return () => {
			clearTimeout(timer);
			delete rail.dataset.closingGap;
		};
		// `patronMoved` is read when cards change; flipping it must not re-centre.
	}, [order]);

	// The hero chose another card without the row moving (undo, a failed dismiss).
	useEffect(() => {
		if (activeId == null) return;
		const index = orderRef.current.indexOf(activeId);
		if (index >= 0 && Math.round(positionRef.current) !== index) goTo(index);
	}, [activeId, goTo]);

	const { isDragging, shouldSuppressClick } = useHorizontalRailPointerDrag(
		railRef,
		order.length > 1,
	);

	useEffect(() => {
		const rail = railRef.current;
		if (!rail) return;
		draggingRef.current = isDragging;
		if (isDragging) {
			// Snapping would pull against the pointer.
			rail.dataset.free = "";
			return;
		}
		if (rail.dataset.free == null) return;
		const start = orderRef.current.indexOf(activeIdRef.current ?? -1);
		const moved = positionRef.current - start;
		const isShortFlick =
			Math.abs(moved) > DRAG_STEP_SHARE && Math.abs(moved) < 0.5;
		goTo(
			isShortFlick ? start + Math.sign(moved) : Math.round(positionRef.current),
		);
		// A drag that ends exactly on a card scrolls nowhere, so settle by hand.
		if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
		settleTimerRef.current = setTimeout(settle, SETTLE_MS);
	}, [goTo, isDragging, railRef, settle]);

	useEffect(() => {
		const rail = railRef.current;
		if (!rail) return;
		let frame = 0;
		const onScroll = () => {
			if (frame === 0) {
				frame = requestAnimationFrame(() => {
					frame = 0;
					paint();
				});
			}
			if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
			settleTimerRef.current = setTimeout(settle, SETTLE_MS);
		};
		rail.addEventListener("scroll", onScroll, { passive: true });
		// Rotating the phone or resizing keeps the same card in the middle.
		const observer = new ResizeObserver(() => {
			const index = Math.round(positionRef.current);
			paint();
			rail.scrollLeft = index * pitchRef.current;
			paint();
		});
		observer.observe(rail);
		return () => {
			rail.removeEventListener("scroll", onScroll);
			observer.disconnect();
			cancelAnimationFrame(frame);
			if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
		};
	}, [paint, railRef, settle]);

	const onKeyDown = useCallback(
		(event: KeyboardEvent<HTMLElement>) => {
			if (event.defaultPrevented || event.altKey || event.metaKey) return;
			if (event.ctrlKey || event.shiftKey) return;
			const step =
				event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
			const target = event.target as HTMLElement;
			// Menus render elsewhere in the page but still bubble through React.
			if (step === 0 || !railRef.current?.contains(target)) return;
			if (target.closest(ARROW_KEY_OWNERS)) return;
			event.preventDefault();
			// The card being left turns inert; keep focus on the row instead.
			if (target !== railRef.current) {
				railRef.current.focus({ preventScroll: true });
			}
			goTo((goalRef.current ?? Math.round(positionRef.current)) + step);
		},
		[goTo, railRef],
	);

	const onClickCapture = useCallback(
		(event: MouseEvent<HTMLElement>) => {
			if (!shouldSuppressClick()) return;
			event.preventDefault();
			event.stopPropagation();
		},
		[shouldSuppressClick],
	);

	return { nearestId, goToId, onKeyDown, onClickCapture };
}
