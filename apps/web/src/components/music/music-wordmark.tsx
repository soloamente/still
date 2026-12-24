"use client";

import { cn } from "@still/ui/lib/utils";
import { useEffect, useState } from "react";

import type { ArtistPhoto } from "@/lib/music/music-types";
import { type WordmarkLook, wordmarkLook } from "@/lib/music/wordmark";

type Shown = { look: WordmarkLook; ratio: number };

/** After this the plain name stays, so a slow picture never leaves a gap. */
const WAIT_MS = 2_000;
const SAMPLE_WIDTH = 160;
/** Long and tall marks take up about the same room. */
const AREA_REM = 72;
const MAX_WIDTH_REM = 26;
const MAX_HEIGHT_REM = 8;

function readShown(image: HTMLImageElement): Shown | null {
	const ratio = image.naturalWidth / image.naturalHeight;
	const height = Math.max(1, Math.round(SAMPLE_WIDTH / ratio));
	const canvas = document.createElement("canvas");
	canvas.width = SAMPLE_WIDTH;
	canvas.height = height;
	const context = canvas.getContext("2d", { willReadFrequently: true });
	if (!context) return null;
	context.drawImage(image, 0, 0, SAMPLE_WIDTH, height);
	const { data } = context.getImageData(0, 0, SAMPLE_WIDTH, height);
	const look = wordmarkLook(data, SAMPLE_WIDTH, height);
	return look ? { look, ratio } : null;
}

const isLightTheme = () =>
	document.documentElement.classList.contains("theme-lobby-light");

/** `undefined` while finding out, null when the plain name should stay. */
export function useWordmark(url: string | null): Shown | null | undefined {
	const [found, setFound] = useState<{ url: string; shown: Shown | null }>();
	useEffect(() => {
		if (!url) return;
		const image = new Image();
		const stop = () => {
			clearTimeout(timer);
			image.onload = null;
			image.onerror = null;
		};
		const settle = (shown: Shown | null) => {
			stop();
			setFound({ url, shown });
		};
		const timer = setTimeout(() => settle(null), WAIT_MS);
		image.crossOrigin = "anonymous";
		image.onload = () => {
			let shown: Shown | null = null;
			try {
				shown = readShown(image);
			} catch (error) {
				console.warn("[music] logo couldn't be read", error);
			}
			// Dark art on a dark page can't be read, nor light on light.
			const hidden = isLightTheme() ? "light-art" : "dark-art";
			settle(shown?.look === hidden ? null : shown);
		};
		image.onerror = () => settle(null);
		image.src = url;
		return stop;
	}, [url]);
	if (!url) return null;
	return found?.url === url ? found.shown : undefined;
}

/** The name as its own logo or signature, or in type when there is none. */
export function MusicTitle({
	title,
	mark,
}: {
	title: string;
	mark: ArtistPhoto | null;
}) {
	const shown = useWordmark(mark?.url ?? null);
	const width = shown
		? Math.min(
				Math.sqrt(AREA_REM * shown.ratio),
				MAX_HEIGHT_REM * shown.ratio,
				MAX_WIDTH_REM,
			)
		: 0;
	const image = mark ? `url("${mark.url}")` : undefined;
	return (
		<h1
			className={cn(
				"max-w-full text-balance font-semibold text-4xl text-foreground leading-[1.05] tracking-tight sm:text-5xl",
				shown === undefined && "opacity-0",
			)}
		>
			{shown ? (
				<>
					<span className="sr-only">{title}</span>
					<span
						aria-hidden
						className={cn(
							"mx-auto block max-w-full",
							shown.look === "ink"
								? "bg-foreground"
								: "bg-center bg-contain bg-no-repeat",
						)}
						style={{
							width: `${width}rem`,
							aspectRatio: shown.ratio,
							...(shown.look === "ink"
								? { mask: `${image} center / contain no-repeat` }
								: { backgroundImage: image }),
						}}
					/>
				</>
			) : (
				title
			)}
		</h1>
	);
}
