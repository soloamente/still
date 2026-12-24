/**
 * Adaptive theme seed on <html> (`ListingDetailAdaptiveTheme`).
 *
 * `html.theme-adaptive` glides `--adaptive-seed` / `--adaptive-accent` over
 * 900ms (`globals.css`). Both are inherited, so every frame of that glide
 * restyles the whole document. Two things keep it off the critical frames:
 *
 * - A seed change waits for a running view transition to finish. The poster
 *   ↔ detail morph animates its group's width/height on the main thread, so a
 *   glide started under it (a detail page closing as the lobby morphs back)
 *   dropped the morph to ~20fps.
 * - While the glide runs, `html.adaptive-theme-gliding` stops color-only
 *   descendant transitions from restarting on every frame (the root glide
 *   already moves those colors smoothly).
 *
 * A new seed arrives behind a glimm band in its own colours
 * (`adaptive-theme-glimm.ts`); clearing the seed never sweeps.
 *
 * Only the latest request is applied, so a deferred clear from the page being
 * left can never wipe the seed of the page that replaced it.
 */

import {
	type AdaptiveSweep,
	playAdaptiveSeedSweep,
} from "@/lib/adaptive-theme-glimm";

/** Matches the `--adaptive-seed` transition in `globals.css`, plus a frame. */
const ADAPTIVE_GLIDE_MS = 920;

export const ADAPTIVE_THEME_GLIDING_CLASS = "adaptive-theme-gliding";

export type AdaptiveSeed = { seed: string; accent: string };

/**
 * Seed and accent for a colour sampled from art. The seed keeps the hue at a
 * fixed lightness (chroma capped), so bright or washed-out art still gives a
 * dark shell that keeps white text readable. The accent is the same hue, light
 * enough to read on that shell.
 */
export function adaptiveSeedFromArt(rgb: string): AdaptiveSeed {
	return {
		seed: `oklch(from ${rgb} 0.33 min(c, 0.11) h)`,
		accent: `oklch(from ${rgb} 0.8 min(c, 0.13) h)`,
	};
}

let desired: AdaptiveSeed | null = null;
let applied: AdaptiveSeed | null = null;
let flushFrame = 0;
let glideTimer: ReturnType<typeof setTimeout> | undefined;
/** A glimm band carrying the next seed in (`adaptive-theme-glimm`). */
let sweep: AdaptiveSweep | null = null;
let sweepFrame = 0;
let sweepAtMidpoint = false;

function sameSeed(a: AdaptiveSeed | null, b: AdaptiveSeed | null): boolean {
	return a?.seed === b?.seed && a?.accent === b?.accent;
}

/** Whether a view transition is animating right now. */
export function isViewTransitionActive(): boolean {
	if (typeof document === "undefined") return false;
	try {
		return document.documentElement.matches(":active-view-transition");
	} catch {
		// Browsers without the pseudo-class run no view transitions.
		return false;
	}
}

function writeSeed(next: AdaptiveSeed | null): void {
	const root = document.documentElement;
	root.classList.add(ADAPTIVE_THEME_GLIDING_CLASS);
	if (next) {
		root.style.setProperty("--adaptive-seed", next.seed);
		root.style.setProperty("--adaptive-accent", next.accent);
	} else {
		root.style.removeProperty("--adaptive-seed");
		root.style.removeProperty("--adaptive-accent");
	}
	applied = next;
	clearTimeout(glideTimer);
	glideTimer = setTimeout(() => {
		root.classList.remove(ADAPTIVE_THEME_GLIDING_CLASS);
	}, ADAPTIVE_GLIDE_MS);
}

/**
 * Write the desired seed — never under a running view transition (the
 * poster morph), and not before a band carrying it in reaches its midpoint.
 */
function flush(): void {
	flushFrame = 0;
	if (isViewTransitionActive()) {
		flushFrame = requestAnimationFrame(flush);
		return;
	}
	if (sweep && !sweepAtMidpoint && desired) return;
	if (!sameSeed(desired, applied)) writeSeed(desired);
}

function scheduleFlush(): void {
	if (flushFrame) return;
	flush();
}

/**
 * Start the band as soon as the content asks for its colour — even while the
 * loader → content view transition still runs — so the colour lands behind
 * it. A frame late: the page being left clears its seed in the same commit
 * the new page sets one.
 */
function startSweep(): void {
	sweepFrame = 0;
	if (sweep || !desired || sameSeed(desired, applied)) return;
	sweepAtMidpoint = false;
	sweep = playAdaptiveSeedSweep(
		desired,
		() => {
			sweepAtMidpoint = true;
			scheduleFlush();
		},
		() => {
			sweep = null;
		},
	);
	scheduleFlush();
}

/**
 * Ask for this seed (or none) on <html>. A new seed arrives behind a glimm
 * band; otherwise it is applied now when no view transition is running, or
 * on the first frame after it ends.
 *
 * `sweep: false` only glides: for a page whose title changes often (the
 * suggestion cards on `/home`), where a band every time would be too much.
 */
export function requestAdaptiveSeed(
	next: AdaptiveSeed | null,
	{ sweep: withSweep = true }: { sweep?: boolean } = {},
): void {
	if (typeof document === "undefined") return;
	desired = next;
	if ((!next || !withSweep) && sweep) {
		// Left the page mid-sweep: drop the band and clear.
		sweep.cancel();
		sweep = null;
	}
	if (next && withSweep && !sweep && !sameSeed(next, applied)) {
		if (sweepFrame === 0) sweepFrame = requestAnimationFrame(startSweep);
		return;
	}
	scheduleFlush();
}
