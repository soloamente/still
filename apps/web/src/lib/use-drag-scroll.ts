"use client";

import { type RefObject, useEffect } from "react";

const DRAG_START_PX = 5;

/**
 * Lets a mouse drag a sideways scroller; touch and trackpads already scroll it.
 * Writes `scrollLeft` straight to the element, so React never renders mid-drag.
 */
export function useDragScroll(ref: RefObject<HTMLElement | null>): void {
	useEffect(() => {
		const node = ref.current;
		if (!node) return;
		let start: { x: number; left: number; id: number } | null = null;
		let isDragging = false;

		const down = (event: PointerEvent) => {
			if (event.pointerType !== "mouse" || event.button !== 0) return;
			isDragging = false;
			start = { x: event.clientX, left: node.scrollLeft, id: event.pointerId };
		};
		const move = (event: PointerEvent) => {
			if (!start || event.pointerId !== start.id) return;
			const moved = event.clientX - start.x;
			if (!isDragging) {
				if (Math.abs(moved) < DRAG_START_PX) return;
				isDragging = true;
				node.setPointerCapture(event.pointerId);
				node.dataset.dragging = "";
			}
			node.scrollLeft = start.left - moved;
		};
		const end = () => {
			start = null;
			delete node.dataset.dragging;
		};
		// Letting go over a bar must not open it.
		const click = (event: MouseEvent) => {
			if (!isDragging) return;
			isDragging = false;
			event.preventDefault();
			event.stopPropagation();
		};

		node.addEventListener("pointerdown", down);
		node.addEventListener("pointermove", move);
		node.addEventListener("pointerup", end);
		node.addEventListener("pointercancel", end);
		node.addEventListener("click", click, true);
		return () => {
			node.removeEventListener("pointerdown", down);
			node.removeEventListener("pointermove", move);
			node.removeEventListener("pointerup", end);
			node.removeEventListener("pointercancel", end);
			node.removeEventListener("click", click, true);
		};
	}, [ref]);
}
