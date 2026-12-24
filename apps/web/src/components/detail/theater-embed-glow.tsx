"use client";

import { useEffect, useRef, useState } from "react";

import { mirrorAction } from "@/lib/glow-mirror-sync";
import {
	ensureYouTubeIframeApi,
	type YouTubePlayer,
} from "@/lib/youtube-iframe-api";

const SYNC_EVERY_MS = 250;
const PLAYING = 1;

/** A second video isn't worth it when motion or data is being saved. */
function canMirror(): boolean {
	const { connection } = navigator as Navigator & {
		connection?: { saveData?: boolean };
	};
	return (
		!connection?.saveData &&
		!window.matchMedia("(prefers-reduced-motion: reduce)").matches
	);
}

function read(player: YouTubePlayer) {
	return { state: player.getPlayerState(), time: player.getCurrentTime() };
}

/**
 * Live light for a YouTube trailer. Its pixels can't be copied out of the frame,
 * but the frame itself can be blurred: this is a small muted copy of the same
 * video, kept in step with the one being watched. It stays invisible until it
 * plays, so the still behind it (`TheaterGlow`) covers every failure.
 */
export function TheaterEmbedGlow({
	videoId,
	main,
}: {
	videoId: string;
	/** The player being watched. */
	main: YouTubePlayer;
}) {
	const hostRef = useRef<HTMLDivElement>(null);
	const [isLit, setIsLit] = useState(false);

	useEffect(() => {
		const host = hostRef.current;
		if (!host || !canMirror()) return;
		let cancelled = false;
		let mirror: YouTubePlayer | null = null;
		let isMirrorReady = false;
		let lastSeek = Number.NEGATIVE_INFINITY;

		const sync = () => {
			if (!mirror || !isMirrorReady) return;
			const now = performance.now();
			const copy = read(mirror);
			const action = mirrorAction(read(main), copy, now - lastSeek);
			if (action.kind === "play") mirror.playVideo();
			if (action.kind === "pause") mirror.pauseVideo();
			if (action.kind === "seek") {
				lastSeek = now;
				mirror.seekTo(action.to, true);
				mirror.playVideo();
			}
			if (copy.state === PLAYING) setIsLit(true);
		};

		ensureYouTubeIframeApi()
			.then((YT) => {
				if (cancelled) return;
				const mount = document.createElement("div");
				host.replaceChildren(mount);
				mirror = new YT.Player(mount, {
					videoId,
					width: "100%",
					height: "100%",
					playerVars: {
						autoplay: 1,
						mute: 1,
						controls: 0,
						disablekb: 1,
						playsinline: 1,
						rel: 0,
						iv_load_policy: 3,
						origin: window.location.origin,
					},
					events: {
						onReady: (event) => {
							event.target.mute();
							isMirrorReady = true;
						},
					},
				});
			})
			.catch((error: unknown) => {
				console.error("[theater] live glow unavailable", error);
			});
		const timer = window.setInterval(sync, SYNC_EVERY_MS);

		return () => {
			cancelled = true;
			window.clearInterval(timer);
			// The watched frame belongs to React; only the copy is ours to remove.
			host.replaceChildren();
			setIsLit(false);
		};
	}, [main, videoId]);

	return (
		<div
			ref={hostRef}
			aria-hidden
			inert
			data-lit={isLit}
			className="theater-embed-glow"
		/>
	);
}
