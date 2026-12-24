import { flushSync } from "react-dom";

/** Matches the Settings palette tile radius (`rounded-xl`) so the reveal starts flush with it. */
const REVEAL_START_RADIUS_PX = 12;

/**
 * Swaps the palette inside a view transition and grows the new theme out of the
 * picked tile. Falls back to an instant swap when view transition types are not
 * supported or the patron prefers reduced motion.
 */
export function revealAppTheme(tile: DOMRect, applyTheme: () => void): void {
	if (
		typeof document.startViewTransition !== "function" ||
		!CSS.supports("selector(:active-view-transition-type(theme-switcher))") ||
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	) {
		applyTheme();
		return;
	}

	// Clip the new snapshot to the tile's box, then open it past the viewport corners.
	const right = document.documentElement.clientWidth - tile.right;
	const bottom = window.innerHeight - tile.bottom;
	const from = `inset(${tile.top}px ${right}px ${bottom}px ${tile.left}px round ${REVEAL_START_RADIUS_PX}px)`;
	const transition = document.startViewTransition({
		types: ["theme-switcher"],
		// The palette class must land on `<html>` before the new snapshot is taken.
		update: () => flushSync(applyTheme),
	});

	// A newer pick can skip this transition before it is ready; ignore that rejection.
	void transition.ready.then(
		() => {
			document.documentElement.animate(
				{ clipPath: [from, "inset(-12vmax round 12vmax)"] },
				{
					pseudoElement: "::view-transition-new(root)",
					duration: 440,
					easing: "cubic-bezier(.68,.05,.82,.4)",
				},
			);
		},
		() => {},
	);
}
