"use client";

import { useEffect, useRef } from "react";

import { foilPositionFromPointer } from "@/lib/foil-position";
import { followTilt } from "@/lib/foil-tilt";

/** Goes on the clipped poster frame, so scrolling can move the light too. */
export const POSTER_FOIL_FRAME_CLASSNAME = "poster-foil-frame";

/**
 * Metallic sheen over the poster of a title rated 10. Place it right after the
 * artwork, inside the frame. Decorative: the score itself must also be in the
 * caption or the accessible name. Styles: `signature-effects.css`.
 */
export function PosterFoil() {
	const foilRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const foil = foilRef.current;
		const frame = foil?.parentElement;
		if (!foil || !frame) return;
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

		function handleMove(event: PointerEvent) {
			if (!foil || !frame || event.pointerType !== "mouse") return;
			const position = foilPositionFromPointer(
				{ x: event.clientX, y: event.clientY },
				frame.getBoundingClientRect(),
			);
			if (!position) return;
			foil.dataset.lit = "";
			foil.style.setProperty("--foil-x", `${position.x}%`);
			foil.style.setProperty("--foil-y", `${position.y}%`);
		}
		function handleLeave(event: PointerEvent) {
			if (!foil || event.pointerType !== "mouse") return;
			delete foil.dataset.lit;
			foil.style.removeProperty("--foil-x");
			foil.style.removeProperty("--foil-y");
		}

		frame.addEventListener("pointermove", handleMove);
		frame.addEventListener("pointerleave", handleLeave);
		const stopTilt = followTilt(foil);
		return () => {
			frame.removeEventListener("pointermove", handleMove);
			frame.removeEventListener("pointerleave", handleLeave);
			stopTilt();
		};
	}, []);

	return <div ref={foilRef} aria-hidden className="poster-foil" />;
}
