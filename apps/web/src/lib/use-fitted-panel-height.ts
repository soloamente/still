"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Offset sizes are whole pixels, so a re-measure can differ by one. */
const ROUNDING_PX = 1;

/**
 * Pixel height that makes a panel wrap its scrolling content, so CSS can
 * transition between sizes (`auto` heights cannot animate).
 *
 * `panelRef` goes on the panel, `wellRef` on the flexible box that takes the
 * leftover space, `contentRef` on the content that scrolls inside it. `hold`
 * keeps the current size, e.g. while a skeleton stands in for unknown results.
 */
export function useFittedPanelHeight(hold: boolean) {
	const [height, setHeight] = useState<number | null>(null);
	const panelRef = useRef<HTMLDivElement>(null);
	const wellRef = useRef<HTMLDivElement>(null);
	const contentNodeRef = useRef<HTMLDivElement | null>(null);
	const observerRef = useRef<ResizeObserver | null>(null);
	const holdRef = useRef(hold);
	const frameRef = useRef(0);

	const fit = useCallback(() => {
		const panel = panelRef.current;
		const well = wellRef.current;
		const content = contentNodeRef.current;
		if (holdRef.current || !panel || !well || !content) return;
		// Offset sizes ignore the open / close scale. The bars around the well
		// keep their size mid-transition, so this is right at any moment.
		const bars = panel.offsetHeight - well.offsetHeight;
		const next = bars + content.offsetHeight;
		setHeight((prev) =>
			prev !== null && Math.abs(prev - next) <= ROUNDING_PX ? prev : next,
		);
	}, []);

	// Measuring on the next frame skips half-finished renders, such as a rail that
	// is empty for one commit before its skeleton appears.
	const scheduleFit = useCallback(() => {
		cancelAnimationFrame(frameRef.current);
		frameRef.current = requestAnimationFrame(fit);
	}, [fit]);

	const contentRef = useCallback(
		(node: HTMLDivElement | null) => {
			observerRef.current?.disconnect();
			observerRef.current = null;
			contentNodeRef.current = node;
			if (!node) {
				cancelAnimationFrame(frameRef.current);
				setHeight(null);
				return;
			}
			const observer = new ResizeObserver(scheduleFit);
			observer.observe(node);
			observerRef.current = observer;
		},
		[scheduleFit],
	);

	// Every render can add or drop a bar (recent searches) without resizing the
	// content; measuring the same height again is a no-op.
	useEffect(() => {
		holdRef.current = hold;
		scheduleFit();
	});

	return { panelRef, wellRef, contentRef, height };
}
