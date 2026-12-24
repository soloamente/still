"use client";

import { useEffect } from "react";

import { musicCoverUrl } from "@/lib/music/music-cover";
import { usePreviewPlayer } from "@/lib/music/preview-player";
import { useSearchDialogPeoplePortraitScrimColor } from "@/lib/use-search-dialog-people-portrait-scrim-color";

/** Matches the fade in `music.css`, plus a frame. */
const FADE_MS = 620;
const FADING_CLASS = "music-tint-fading";

let fadeTimer: ReturnType<typeof setTimeout> | undefined;

/** Lets the page's surfaces fade to a colour that is about to change. */
export function fadeSurfaces(): void {
	const root = document.documentElement;
	root.classList.add(FADING_CLASS);
	clearTimeout(fadeTimer);
	fadeTimer = setTimeout(() => root.classList.remove(FADING_CLASS), FADE_MS);
}

/** Swaps the page's colour, or gives the theme its own back. */
function setTint(rgb: string | null): void {
	const root = document.documentElement;
	if (!rgb && !root.hasAttribute("data-music-tint")) return;
	fadeSurfaces();
	if (rgb) root.style.setProperty("--music-art", rgb);
	else root.style.removeProperty("--music-art");
	root.toggleAttribute("data-music-tint", rgb !== null);
}

/**
 * The whole page takes the colour of the cover that plays: the song started in
 * Sense, else `listeningCover`, what the person hears on their own service.
 */
export function useMusicPageTint(listeningCover: string | null = null): void {
	const playerCover = usePreviewPlayer(({ status, queue, index }) =>
		status === "playing" || status === "loading"
			? (queue[index]?.coverUrl ?? null)
			: null,
	);
	const coverUrl = playerCover ?? listeningCover;
	const rgb = useSearchDialogPeoplePortraitScrimColor(
		musicCoverUrl(coverUrl, 250),
	);
	const tint = coverUrl ? rgb : null;

	useEffect(() => setTint(tint), [tint]);
	useEffect(() => () => setTint(null), []);
}
