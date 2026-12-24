"use client";

import Image, { type ImageProps } from "next/image";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

import {
	coverCrop,
	initialPosterPhase,
	loadedPosterPhase,
	markPosterSeen,
	type PosterDevelopPhase,
	wasPosterSeen,
} from "@/lib/poster-develop";

/** Few enough pixels that stretching them back out is the blur. */
const TINT_WIDTH = 12;
const TINT_HEIGHT = 18;

const subscribeNever = () => () => {};
const useIsomorphicLayoutEffect =
	typeof window === "undefined" ? () => {} : useLayoutEffect;

function paintTint(canvas: HTMLCanvasElement, image: HTMLImageElement): void {
	const context = canvas.getContext("2d");
	if (!context || image.naturalWidth === 0) return;
	const crop = coverCrop(
		{ width: image.naturalWidth, height: image.naturalHeight },
		{ width: image.clientWidth, height: image.clientHeight },
	);
	context.imageSmoothingQuality = "high";
	context.drawImage(
		image,
		crop.x,
		crop.y,
		crop.width,
		crop.height,
		0,
		0,
		TINT_WIDTH,
		TINT_HEIGHT,
	);
}

/**
 * A `fill` poster image that develops like a photo when it had to be waited
 * for: its own colours first, then the sharp picture over them. Use it inside
 * a positioned frame that clips. Styles: `signature-effects.css`.
 */
export function DevelopingImage(
	props: Omit<ImageProps, "src" | "fill" | "onLoad" | "onError"> & {
		src: string;
	},
) {
	const { src, alt, ...rest } = props;
	const imageRef = useRef<HTMLImageElement>(null);
	const tintRef = useRef<HTMLCanvasElement>(null);
	const waitingSinceRef = useRef(0);
	const [phase, setPhase] = useState<PosterDevelopPhase>("shown");
	// False only while React takes over server HTML: that is the first paint.
	const onClient = useSyncExternalStore(
		subscribeNever,
		() => true,
		() => false,
	);
	const [mountedOnClient] = useState(onClient);

	useIsomorphicLayoutEffect(() => {
		const image = imageRef.current;
		if (!image) return;
		const next = initialPosterPhase({
			seen: wasPosterSeen(src),
			complete: image.complete,
			naturalWidth: image.naturalWidth,
			firstPaint: Boolean(rest.priority) && !mountedOnClient,
		});
		waitingSinceRef.current = performance.now();
		setPhase(next);
	}, [src, rest.priority, mountedOnClient]);

	useIsomorphicLayoutEffect(() => {
		if (phase !== "developing") return;
		if (tintRef.current && imageRef.current) {
			paintTint(tintRef.current, imageRef.current);
		}
	}, [phase]);

	function handleLoad() {
		markPosterSeen(src);
		const waited = performance.now() - waitingSinceRef.current;
		setPhase((current) => loadedPosterPhase(current, waited));
	}

	return (
		<>
			{phase === "shown" ? null : (
				<div className="poster-shimmer" aria-hidden />
			)}
			{phase === "developing" ? (
				<canvas
					ref={tintRef}
					width={TINT_WIDTH}
					height={TINT_HEIGHT}
					aria-hidden
					className="poster-develop-tint"
				/>
			) : null}
			<Image
				{...rest}
				ref={imageRef}
				src={src}
				alt={alt}
				fill
				data-develop={phase}
				onLoad={handleLoad}
				onError={() => setPhase("shown")}
				onAnimationEnd={() => setPhase("shown")}
			/>
		</>
	);
}
