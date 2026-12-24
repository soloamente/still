"use client";

import { motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import {
	LOG_RATING_MORPH_TRANSITION,
	LOG_RATING_STAGGER_S,
} from "@/lib/log-rating-motion";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

/**
 * Figma frame 305 "Group 107": the poster sits on two wider, shorter cards
 * that peek out left and right. Sizes keep the Figma ratios to the poster
 * (188 × 280 poster, 246 × 254 middle card, 283 × 208 back card).
 */
const POSTER = { width: 104, height: 155 };
const BACK_CARDS = [
	{ width: 157, height: 115, className: "bg-foreground/[0.05]" },
	{ width: 136, height: 141, className: "bg-foreground/[0.1]" },
] as const;
const RADIUS_PX = 14;

export function QuickLogPosterStack({ posterUrl }: { posterUrl: string }) {
	const reduceMotion = useReducedMotion() ?? false;
	const back = BACK_CARDS[0];

	return (
		<div
			className="relative mx-auto mb-5 grid place-items-center"
			style={{ width: back.width, height: POSTER.height }}
			aria-hidden
		>
			{BACK_CARDS.map((card, index) => (
				<motion.span
					key={card.width}
					className={`absolute ${card.className}`}
					style={{
						width: card.width,
						height: card.height,
						borderRadius: RADIUS_PX,
					}}
					// The cards fan out from behind the poster (warmth-slider morph timing).
					initial={
						reduceMotion
							? false
							: { scaleX: POSTER.width / card.width, opacity: 0 }
					}
					animate={{ scaleX: 1, opacity: 1 }}
					transition={{
						...LOG_RATING_MORPH_TRANSITION,
						delay: reduceMotion ? 0 : 0.08 + (1 - index) * LOG_RATING_STAGGER_S,
					}}
				/>
			))}
			<div
				className="relative overflow-hidden bg-muted/30"
				style={{
					width: POSTER.width,
					height: POSTER.height,
					borderRadius: RADIUS_PX,
				}}
			>
				<Image
					src={tmdbCorsSrc(posterUrl)}
					crossOrigin={tmdbCrossOrigin(posterUrl)}
					alt=""
					fill
					sizes={`${POSTER.width}px`}
					className="object-cover"
					unoptimized
				/>
			</div>
		</div>
	);
}
