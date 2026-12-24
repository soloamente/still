"use client";

import { useEffect, useRef, useState } from "react";

import type { HeroSteamVideo } from "@/lib/game-hero-clips";

/**
 * Looping Steam video inside a game card, silent until the patron turns sound on. Fades in only once it is
 * actually playing, so the artwork underneath covers loading and failures.
 */
export function GamesForYouHeroVideo({
	video,
	muted = true,
	className,
	onPlaying,
}: {
	video: HeroSteamVideo;
	muted?: boolean;
	className?: string;
	/** Fires the first time the video actually plays. */
	onPlaying?: () => void;
}) {
	const ref = useRef<HTMLVideoElement>(null);
	const [playing, setPlaying] = useState(false);
	const hlsUrl = video.kind === "hls" ? video.url : null;

	useEffect(() => {
		const element = ref.current;
		if (!element || !hlsUrl) return;
		// Safari plays HLS natively; everyone else loads hls.js on demand.
		if (element.canPlayType("application/vnd.apple.mpegurl")) {
			element.src = hlsUrl;
			return;
		}
		let destroyed = false;
		let hls: { destroy(): void } | null = null;
		import("hls.js")
			.then(({ default: Hls }) => {
				if (destroyed || !Hls.isSupported()) return;
				const instance = new Hls({ capLevelToPlayerSize: true });
				instance.loadSource(hlsUrl);
				instance.attachMedia(element);
				hls = instance;
			})
			.catch((error: unknown) =>
				console.error("[games] hls.js failed to load", error),
			);
		return () => {
			destroyed = true;
			hls?.destroy();
		};
	}, [hlsUrl]);

	// Pause while the tab is hidden — a background loop should not burn bandwidth.
	useEffect(() => {
		const onVisibility = () => {
			const element = ref.current;
			if (!element) return;
			if (document.hidden) element.pause();
			else element.play().catch(() => {});
		};
		document.addEventListener("visibilitychange", onVisibility);
		return () => document.removeEventListener("visibilitychange", onVisibility);
	}, []);

	return (
		<video
			ref={ref}
			aria-hidden
			tabIndex={-1}
			muted={muted}
			autoPlay
			loop
			playsInline
			preload="auto"
			onPlaying={() => {
				if (playing) return;
				setPlaying(true);
				onPlaying?.();
			}}
			className={className}
			style={{
				opacity: playing ? 1 : 0,
				transition: "opacity 700ms ease-out",
			}}
		>
			{video.kind === "clip" ? (
				<>
					{video.webmUrl ? (
						<source src={video.webmUrl} type="video/webm" />
					) : null}
					<source src={video.mp4Url} type="video/mp4" />
				</>
			) : null}
		</video>
	);
}
