"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { HomeTasteHeroYouTubeTrailer } from "@/components/home/home-taste-hero-youtube-trailer";
import { parseTasteHeroYouTubeEmbed } from "@/lib/home-taste-hero-youtube-embed";

/** The still holds this long before a player is even created, so swiping past costs nothing. */
const DWELL_MS = 700;
/** YouTube draws its own controls and title over the first seconds. Play them behind the still. */
const YOUTUBE_CHROME_MS = 3200;

/** Trailer inside the current card. Sits over the still and fades in once it is really playing. */
export function SuggestionTrailer({
	src,
	title,
	muted,
	onRevealed,
}: {
	src: string;
	title: string;
	muted: boolean;
	onRevealed: () => void;
}) {
	const [started, setStarted] = useState(false);
	const [blocked, setBlocked] = useState(false);
	const [playing, setPlaying] = useState(false);
	const [revealed, setRevealed] = useState(false);
	const onRevealedRef = useRef(onRevealed);
	onRevealedRef.current = onRevealed;

	useEffect(() => {
		const timer = setTimeout(() => setStarted(true), DWELL_MS);
		return () => clearTimeout(timer);
	}, []);

	useEffect(() => {
		if (!playing) return;
		const timer = setTimeout(() => {
			setRevealed(true);
			onRevealedRef.current();
		}, YOUTUBE_CHROME_MS);
		return () => clearTimeout(timer);
	}, [playing]);

	if (!started || blocked) return null;
	const youtube = parseTasteHeroYouTubeEmbed(src);

	return (
		<motion.div
			aria-hidden
			className="pointer-events-none absolute inset-0 z-[1] bg-absolute-black"
			initial={{ opacity: 0 }}
			animate={{ opacity: revealed ? 1 : 0 }}
			exit={{ opacity: 0, transition: { duration: 0.25 } }}
			transition={{ duration: 0.8, ease: "easeOut" }}
		>
			{youtube ? (
				<HomeTasteHeroYouTubeTrailer
					videoId={youtube.videoId}
					origin={youtube.origin}
					className="absolute inset-0"
					muted={muted}
					onBlocked={() => setBlocked(true)}
					onPlaying={() => setPlaying(true)}
				/>
			) : (
				<iframe
					title={`${title} trailer`}
					tabIndex={-1}
					src={src}
					referrerPolicy="strict-origin-when-cross-origin"
					className="absolute inset-0 size-full border-0"
					allow="autoplay; encrypted-media; picture-in-picture"
					onLoad={() => setPlaying(true)}
				/>
			)}
		</motion.div>
	);
}
