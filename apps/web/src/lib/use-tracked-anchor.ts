"use client";

import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import type { TextareaCaretViewportAnchor } from "@/lib/textarea-caret-viewport";

/** Scrolling has stopped once this long passes without another scroll event. */
const SCROLL_SETTLE_MS = 120;

type TrackedAnchorOptions = {
	fieldRef: RefObject<HTMLTextAreaElement | null>;
	popupRef: RefObject<HTMLElement | null>;
	/** False when the popup sits by the field itself, not by a line in it. */
	followsText: boolean;
};

/**
 * Keeps a popover on its text while the page, the dialog or the field scrolls.
 * `measureKey` names what is being measured; `null` means nothing is.
 *
 * Placing a popover is too slow to redo on every frame. While scrolling, the
 * popup only slides along by a transform; its place is worked out again, flips
 * and edges included, when the scrolling stops.
 */
export function useTrackedAnchor(
	measureKey: string | null,
	measure: () => TextareaCaretViewportAnchor | null,
	{ fieldRef, popupRef, followsText }: TrackedAnchorOptions,
): TextareaCaretViewportAnchor | null {
	const [anchor, setAnchor] = useState<TextareaCaretViewportAnchor | null>(
		null,
	);
	const measureRef = useRef(measure);
	measureRef.current = measure;

	useLayoutEffect(() => {
		if (measureKey == null) {
			setAnchor(null);
			return;
		}
		let frame = 0;
		let settleTimer: ReturnType<typeof setTimeout> | undefined;

		const textTop = () => {
			const field = fieldRef.current;
			if (!field) return 0;
			const scrolled = followsText ? field.scrollTop : 0;
			return field.getBoundingClientRect().top - scrolled;
		};
		const slide = (distance: number) => {
			const popup = popupRef.current;
			if (popup) popup.style.translate = distance ? `0 ${distance}px` : "";
		};

		setAnchor(measureRef.current());
		let placedAt = textTop();

		const settle = () => {
			cancelAnimationFrame(frame);
			if (textTop() === placedAt) return;
			// Both land in one frame, so the popup never jumps between them.
			flushSync(() => setAnchor(measureRef.current()));
			slide(0);
			placedAt = textTop();
		};
		const handleScroll = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => slide(textTop() - placedAt));
			clearTimeout(settleTimer);
			settleTimer = setTimeout(settle, SCROLL_SETTLE_MS);
		};
		const handleResize = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				setAnchor(measureRef.current());
				slide(0);
				placedAt = textTop();
			});
		};

		window.addEventListener("scroll", handleScroll, {
			capture: true,
			passive: true,
		});
		window.addEventListener("resize", handleResize);
		return () => {
			cancelAnimationFrame(frame);
			clearTimeout(settleTimer);
			slide(0);
			window.removeEventListener("scroll", handleScroll, true);
			window.removeEventListener("resize", handleResize);
		};
	}, [measureKey, fieldRef, popupRef, followsText]);

	return anchor;
}
