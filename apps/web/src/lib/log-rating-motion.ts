/**
 * Layout motion for the Quick Log rating sheet, read from the warmth-slider
 * reference: pieces resize in place over ~300 ms with an ease-out, and
 * content swaps crossfade through a light blur.
 */
export const LOG_RATING_MORPH_EASE = [0.22, 1, 0.36, 1] as const;

export const LOG_RATING_MORPH_TRANSITION = {
	duration: 0.3,
	ease: LOG_RATING_MORPH_EASE,
} as const;

/** Gap between rows that enter one after another. */
export const LOG_RATING_STAGGER_S = 0.03;

/** Blur used while content crossfades in or out. */
export const LOG_RATING_SWAP_BLUR = "blur(4px)";

export const logRatingBlurSwap = {
	initial: { opacity: 0, filter: LOG_RATING_SWAP_BLUR, y: 4 },
	animate: { opacity: 1, filter: "blur(0px)", y: 0 },
	exit: { opacity: 0, filter: LOG_RATING_SWAP_BLUR, y: -4 },
} as const;
