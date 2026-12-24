import { useMemo } from "react";

/** Finger travel before a touch counts as a drag or a scroll. */
const TOUCH_SLOP_PX = 6;

type TouchPoint = Readonly<{
	pointerType: string;
	clientX: number;
	clientY: number;
}>;

/** Which way a touch on a horizontal slider is going. */
export function sliderTouchIntent(
	dx: number,
	dy: number,
): "pending" | "drag" | "scroll" {
	if (Math.max(Math.abs(dx), Math.abs(dy)) < TOUCH_SLOP_PX) return "pending";
	return Math.abs(dx) >= Math.abs(dy) ? "drag" : "scroll";
}

/**
 * Keeps a horizontal slider from taking a finger that only wants to scroll.
 * Pair it with `touch-pan-y` on the track. Mouse and pen drag from the press; a
 * finger sets a value only once it moves sideways, or lifts as a tap.
 */
export function useSliderTouchGate() {
	return useMemo(() => {
		let start: { x: number; y: number } | null = null;
		return {
			/** True when the drag starts on this press. */
			press(e: TouchPoint): boolean {
				if (e.pointerType !== "touch") return true;
				start = { x: e.clientX, y: e.clientY };
				return false;
			},
			/** True on the move that turns a waiting touch into a drag. */
			move(e: TouchPoint): boolean {
				if (!start) return false;
				const intent = sliderTouchIntent(
					e.clientX - start.x,
					e.clientY - start.y,
				);
				if (intent !== "pending") start = null;
				return intent === "drag";
			},
			/** True when the touch lifted without moving: a tap. */
			release(): boolean {
				const wasTap = start !== null;
				start = null;
				return wasTap;
			},
			/** The browser took the touch for scrolling. */
			cancel() {
				start = null;
			},
		};
	}, []);
}
