"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { GamesForYouHeroVideo } from "@/components/games/games-for-you-hero-video";
import type { HeroSteamVideo } from "@/lib/game-hero-clips";

/** Same hold as `SuggestionTrailer`: swiping past a card loads no video. */
const DWELL_MS = 700;

/** Steam video inside the current card. Covers the still once it is playing. */
export function SuggestionVideo({
	video,
	muted,
	onRevealed,
}: {
	video: HeroSteamVideo;
	muted: boolean;
	onRevealed: () => void;
}) {
	const [started, setStarted] = useState(false);
	const onRevealedRef = useRef(onRevealed);
	onRevealedRef.current = onRevealed;

	useEffect(() => {
		const timer = setTimeout(() => setStarted(true), DWELL_MS);
		return () => clearTimeout(timer);
	}, []);

	if (!started) return null;
	return (
		<motion.div
			aria-hidden
			className="pointer-events-none absolute inset-0 z-[1]"
			exit={{ opacity: 0, transition: { duration: 0.25 } }}
		>
			<GamesForYouHeroVideo
				video={video}
				muted={muted}
				className="absolute inset-0 size-full object-cover object-center"
				onPlaying={() => onRevealedRef.current()}
			/>
		</motion.div>
	);
}
