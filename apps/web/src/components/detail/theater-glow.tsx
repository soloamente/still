"use client";

import { type RefObject, useEffect, useRef } from "react";

/** A new object each time the picture changes, so the glow repaints. */
export type TheaterPoster = { canvas: HTMLCanvasElement };

const GLOW_WIDTH = 48;
const GLOW_HEIGHT = 27;
const FRAME_GAP_MS = 60;
/** Each new frame is laid over the last, so cuts wash across instead of flashing. */
const FRAME_BLEND = 0.22;

/**
 * Light off the screen: a tiny copy of the playing video, blurred by CSS. The
 * canvas is only ever shown, never read back, so the video's host doesn't need
 * to allow it. A YouTube or Vimeo player is a separate page we can't copy from,
 * so here it keeps the colours of the video's still and drifts (`isLive` false);
 * for YouTube, `TheaterEmbedGlow` then lays the live picture over it.
 */
export function TheaterGlow({
	videoRef,
	poster,
	isLive,
}: {
	videoRef: RefObject<HTMLVideoElement | null>;
	/** The tile's picture; lights the room until the video has frames. */
	poster: TheaterPoster | null;
	isLive: boolean;
}) {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const context = canvasRef.current?.getContext("2d", { alpha: false });
		if (!context) return;
		if (poster) context.drawImage(poster.canvas, 0, 0, GLOW_WIDTH, GLOW_HEIGHT);
		const reducedMotion = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;
		if (!isLive || reducedMotion) return;

		let frame = 0;
		let lastDraw = 0;
		const draw = (now: number) => {
			frame = requestAnimationFrame(draw);
			const video = videoRef.current;
			if (now - lastDraw < FRAME_GAP_MS) return;
			if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
				return;
			}
			lastDraw = now;
			context.globalAlpha = FRAME_BLEND;
			context.drawImage(video, 0, 0, GLOW_WIDTH, GLOW_HEIGHT);
		};
		frame = requestAnimationFrame(draw);
		return () => cancelAnimationFrame(frame);
	}, [isLive, poster, videoRef]);

	return (
		<canvas
			ref={canvasRef}
			width={GLOW_WIDTH}
			height={GLOW_HEIGHT}
			aria-hidden
			data-live={isLive}
			className="theater-glow"
		/>
	);
}
