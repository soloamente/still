import { brandPalette, createShader, playSweep } from "glimm";

import type { AdaptiveSeed } from "@/lib/adaptive-theme-seed";
import { probeWebGl } from "@/lib/detect-software-gpu-rendering";

/**
 * Adaptive theme colour arrival: a glimm band (https://glimm.dev) in the
 * title's own colours sweeps up the page as a detail page's content appears,
 * and the seed is written as the band passes, so the shell takes its colour
 * behind it instead of just fading.
 *
 * Decorative only: a fixed, click-through canvas driven by glimm's core
 * `playSweep` — not `GlimmProvider`, which would take over navigation and
 * fight the poster ↔ hero view transition.
 */

const ADAPTIVE_THEME_CLASS = "theme-adaptive";
/** Rises from the bottom as the content takes over from the loader. */
const SWEEP_DIRECTION = "btt";
/** Band ends trail its middle by this share of the travel: an arch. */
const SWEEP_ARCH = 0.28;
/** Below 1 so the gradient stays in the title's mid tones on the dark shell. */
const SWEEP_BRIGHTNESS = 0.62;
const SWEEP_PEAK_ALPHA = 0.72;
/** Less crest highlight than glimm's 0.55 — that sheen reads as near-white. */
const SWEEP_SWELL = 0.25;
const SWEEP_MS = 1000;
const OUTRO_MS = 240;
/** Early, so the colour glide starts while the band is still on screen. */
const SWEEP_MIDPOINT = 0.38;
/** Below modals (`z-[200]`+), above page chrome. */
const SWEEP_Z_INDEX = "60";

export type AdaptiveSweep = { cancel: () => void };

function canPlaySweep(): boolean {
	if (typeof window === "undefined") return false;
	if (!document.documentElement.classList.contains(ADAPTIVE_THEME_CLASS)) {
		return false;
	}
	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
		return false;
	}
	const probe = probeWebGl();
	// Software GPU: a full-screen shader would stutter the page it decorates.
	return Boolean(probe?.available && !probe.software);
}

function createOverlayCanvas(): HTMLCanvasElement {
	const canvas = document.createElement("canvas");
	canvas.setAttribute("aria-hidden", "true");
	Object.assign(canvas.style, {
		position: "fixed",
		inset: "0",
		width: "100vw",
		height: "100vh",
		pointerEvents: "none",
		zIndex: SWEEP_Z_INDEX,
	});
	document.body.appendChild(canvas);
	return canvas;
}

/**
 * Sweep the band in `seed`'s colours and call `onMidpoint` (write the seed)
 * as it passes. Returns null when no sweep can play — the caller then writes
 * the seed straight away.
 */
export function playAdaptiveSeedSweep(
	seed: AdaptiveSeed,
	onMidpoint: () => void,
	/** Band gone (finished or cancelled). */
	onDone: () => void,
): AdaptiveSweep | null {
	if (!canPlaySweep()) return null;
	const palette = brandPalette([seed.seed, seed.accent]);
	if (!palette) return null;
	const canvas = createOverlayCanvas();
	const ctrl = createShader({
		canvas,
		palette,
		direction: SWEEP_DIRECTION,
		curve: SWEEP_ARCH,
	});
	if (!ctrl) {
		canvas.remove();
		return null;
	}
	let finished = false;
	const teardown = () => {
		if (finished) return;
		finished = true;
		ctrl.destroy();
		canvas.remove();
		onDone();
	};
	const handle = playSweep(ctrl, {
		palette,
		direction: SWEEP_DIRECTION,
		sweepMs: SWEEP_MS,
		outroMs: OUTRO_MS,
		midpoint: SWEEP_MIDPOINT,
		easing: "easeInOutCubic",
		// Muted: the band carries the title's colour, not a bright flash.
		brightness: SWEEP_BRIGHTNESS,
		peakAlpha: SWEEP_PEAK_ALPHA,
		swellAmount: SWEEP_SWELL,
		onMidpoint,
		onComplete: teardown,
	});
	return {
		cancel: () => {
			handle.cancel();
			teardown();
		},
	};
}
