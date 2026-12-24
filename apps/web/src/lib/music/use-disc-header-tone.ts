"use client";

import { type RefObject, useEffect } from "react";

import { fadeSurfaces } from "@/lib/music/use-music-page-tint";

const CHROME_SELECTOR = "[data-app-sticky-chrome]";

/**
 * Lends the disc's colour to the header while the row is on screen, through the
 * same styles as the suggestion cards (`suggestion-cards.css`). The colour is
 * set on the header itself and its surfaces fade: gliding the variable restyles
 * everything in the header on every frame.
 */
export function useDiscHeaderTone(
	ref: RefObject<HTMLElement | null>,
	tone: string | null,
): void {
	useEffect(() => {
		const element = ref.current;
		if (!element) return;
		const root = document.documentElement;
		root.dataset.discRow = "";
		const observer = new IntersectionObserver(([entry]) => {
			fadeSurfaces();
			root.dataset.suggestionTint = entry?.isIntersecting ? "on" : "away";
		});
		observer.observe(element);
		return () => {
			observer.disconnect();
			delete root.dataset.discRow;
			delete root.dataset.suggestionTint;
			document
				.querySelector<HTMLElement>(CHROME_SELECTOR)
				?.style.removeProperty("--suggestion-tone");
		};
	}, [ref]);

	useEffect(() => {
		// No colour yet (art still loading): keep the last one instead of flashing.
		if (!tone) return;
		fadeSurfaces();
		document
			.querySelector<HTMLElement>(CHROME_SELECTOR)
			?.style.setProperty("--suggestion-tone", tone);
	}, [tone]);
}
