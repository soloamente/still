"use client";

import { cn } from "@still/ui/lib/utils";
import { useEffect, useRef } from "react";

import {
	type ArtworkBack,
	drawCardFace,
	loadArtworkFont,
} from "@/lib/cinema-card/card-artwork";
import type { CinemaCardLevelId } from "@/lib/cinema-card/levels";

/** Flat picture of a card, drawn at the size it is shown. Never loads three.js. */
export function CinemaCardStill({
	id,
	back,
	className,
}: {
	id: CinemaCardLevelId;
	/** Shows the back instead of the front. */
	back?: ArtworkBack;
	className?: string;
}) {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		let cancelled = false;
		let family: string | null = null;

		const draw = () => {
			if (cancelled || !family) return;
			const ratio = Math.min(window.devicePixelRatio || 1, 3);
			const width = Math.round(canvas.clientWidth * ratio);
			const height = Math.round(canvas.clientHeight * ratio);
			if (!width || !height) return;
			canvas.width = width;
			canvas.height = height;
			drawCardFace(canvas, { id, family, back, cut: true });
		};
		const observer = new ResizeObserver(draw);
		observer.observe(canvas);
		void loadArtworkFont().then((loaded) => {
			family = loaded;
			draw();
		});
		return () => {
			cancelled = true;
			observer.disconnect();
		};
	}, [id, back]);

	return (
		<canvas
			ref={canvasRef}
			aria-hidden
			className={cn("block aspect-[1024/646] w-full", className)}
		/>
	);
}
