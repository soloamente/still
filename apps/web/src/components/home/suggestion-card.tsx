"use client";

import { env } from "@still/env/web";
import { VolumeUpGlyph18 } from "@still/ui/icons/nucleo-ui/VolumeUpGlyph18";
import { VolumeXmarkGlyph18 } from "@still/ui/icons/nucleo-ui/VolumeXmarkGlyph18";
import { cn } from "@still/ui/lib/utils";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { Fragment, type ReactNode, useEffect, useState } from "react";

import { SuggestionTrailer } from "@/components/home/suggestion-trailer";
import { SuggestionVideo } from "@/components/home/suggestion-video";
import { HoverHint } from "@/components/ui/hover-hint";
import { heroCardTone, suggestionToneStyle } from "@/lib/hero-card-tone";
import { buildTasteHeroTrailerBackgroundSrc } from "@/lib/home-taste-hero-trailer-src";
import { logRatingBlurSwap } from "@/lib/log-rating-motion";
import type { SuggestionArt, SuggestionItem } from "@/lib/suggestion-item";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";
import { useSearchDialogPeoplePortraitScrimColor } from "@/lib/use-search-dialog-people-portrait-scrim-color";

/** Colour sampled from a card's art. `null` until it is known. */
export function useSuggestionArtColor(
	item: SuggestionItem | null,
): string | null {
	return useSearchDialogPeoplePortraitScrimColor(item?.art?.small) ?? null;
}

function SuggestionPicture({
	art,
	isCurrent,
}: {
	art: SuggestionArt;
	isCurrent: boolean;
}) {
	const { small, large } = art;
	return (
		// biome-ignore lint/performance/noImgElement: TMDb and IGDB already serve sized art.
		<img
			src={tmdbCorsSrc(small)}
			srcSet={
				large
					? `${tmdbCorsSrc(small)} 780w, ${tmdbCorsSrc(large)} 1280w`
					: undefined
			}
			sizes="(min-width: 640px) 75vw, 92vw"
			crossOrigin={tmdbCrossOrigin(small)}
			alt=""
			draggable={false}
			decoding="async"
			fetchPriority={isCurrent ? "high" : "low"}
		/>
	);
}

function SuggestionTitle({ item }: { item: SuggestionItem }) {
	const { logoUrl, title } = item;
	const [failedUrl, setFailedUrl] = useState<string | null>(null);
	if (!logoUrl || failedUrl === logoUrl) {
		return (
			<h3 className="line-clamp-2 max-w-[18ch] text-balance font-semibold text-[clamp(1.625rem,4.2cqw,3.5rem)] leading-[1] tracking-[-0.03em]">
				{title}
			</h3>
		);
	}
	return (
		<h3 className="w-[min(68%,28rem)]">
			{/* biome-ignore lint/performance/noImgElement: wordmark at its own size. */}
			<img
				src={tmdbCorsSrc(logoUrl)}
				crossOrigin={tmdbCrossOrigin(logoUrl)}
				alt={title}
				draggable={false}
				onError={() => setFailedUrl(logoUrl)}
				// As tall as the wordmark itself, so the line above follows it. 3:1 holds the space until it loads.
				className="block h-auto max-h-[clamp(3.25rem,8cqw,8.5rem)] w-full object-contain object-bottom [aspect-ratio:auto_3/1]"
			/>
		</h3>
	);
}

function SuggestionFacts({ item }: { item: SuggestionItem }) {
	const { provider, facts } = item;
	if (!provider && facts.length === 0) return null;
	return (
		<p className="flex max-w-full items-center justify-center gap-2 whitespace-nowrap font-medium text-pure-white/80 text-sm tabular-nums sm:text-base">
			{provider ? (
				<span className="inline-flex shrink-0 items-center gap-2">
					<span className="sr-only">On </span>
					{provider.logoUrl ? (
						// biome-ignore lint/performance/noImgElement: small service mark from TMDb.
						<img
							src={tmdbCorsSrc(provider.logoUrl)}
							crossOrigin={tmdbCrossOrigin(provider.logoUrl)}
							alt={provider.name}
							draggable={false}
							className="size-6 rounded-full object-cover sm:size-7"
						/>
					) : (
						provider.name
					)}
				</span>
			) : null}
			{facts.map((fact, index) => (
				<Fragment key={fact}>
					{index > 0 || provider ? (
						<span aria-hidden className="text-pure-white/45">
							·
						</span>
					) : null}
					<span className="truncate">{fact}</span>
				</Fragment>
			))}
		</p>
	);
}

/** One suggestion: art on top melting into its own colour, title and actions below. */
export function SuggestionCard({
	item,
	eyebrow,
	circle,
	status,
	isCurrent,
	hasMedia,
	playTrailer,
	isFinished,
	children,
	onOpen,
	onSelect,
}: {
	item: SuggestionItem;
	eyebrow: ReactNode;
	/** What people the patron follows made of the title. */
	circle: ReactNode;
	/** Takes the place of the year and genres once the title is finished. */
	status: ReactNode;
	/** The centred card. Every other card is a way to bring that card in. */
	isCurrent: boolean;
	/** Far cards stay empty until the patron gets close to them. */
	hasMedia: boolean;
	playTrailer: boolean;
	/** Showing the after-watching step: back to the still, darker behind the form. */
	isFinished: boolean;
	/** Actions, or the after-watching step. */
	children: ReactNode;
	onOpen: () => void;
	onSelect: () => void;
}) {
	const tone = heroCardTone(useSuggestionArtColor(hasMedia ? item : null));
	const reduceMotion = useReducedMotion() ?? false;
	const [soundReady, setSoundReady] = useState(false);
	const [muted, setMuted] = useState(true);
	const canPlay = playTrailer && !isFinished;
	const video = canPlay ? item.video : null;
	const trailer = canPlay && !video ? item.trailer : null;
	const trailerSrc = trailer
		? buildTasteHeroTrailerBackgroundSrc(
				trailer.site,
				trailer.key,
				env.NEXT_PUBLIC_SERVER_URL,
			)
		: null;
	const isPlaying = video != null || trailerSrc != null;

	useEffect(() => {
		if (isPlaying) return;
		// Back to the still: the next play starts silent again.
		setSoundReady(false);
		setMuted(true);
	}, [isPlaying]);

	const soundLabel = muted ? "Turn sound on" : "Turn sound off";
	return (
		<article
			data-finished={isFinished ? "" : undefined}
			aria-label={item.title}
			className="suggestion-card"
			style={suggestionToneStyle(tone)}
		>
			{hasMedia ? (
				<>
					<div className="suggestion-picture">
						{item.art ? (
							<SuggestionPicture art={item.art} isCurrent={isCurrent} />
						) : null}
						<AnimatePresence>
							{video ? (
								<SuggestionVideo
									key="video"
									video={video}
									muted={muted}
									onRevealed={() => setSoundReady(true)}
								/>
							) : trailerSrc ? (
								<SuggestionTrailer
									key={trailerSrc}
									src={trailerSrc}
									title={item.title}
									muted={muted}
									// Vimeo's background player has no sound control.
									onRevealed={() => setSoundReady(trailer?.site !== "Vimeo")}
								/>
							) : null}
						</AnimatePresence>
					</div>
					<div className="suggestion-melt" />
					<div className="suggestion-dim" />
					{isCurrent ? (
						<Link
							href={item.href}
							aria-label={`Open ${item.title}`}
							onClick={onOpen}
							className="absolute inset-0 z-[3] rounded-(--radius) outline-none focus-visible:ring-4 focus-visible:ring-pure-white focus-visible:ring-inset"
						/>
					) : (
						<button
							type="button"
							tabIndex={-1}
							aria-label={`Show ${item.title}`}
							onClick={onSelect}
							className="absolute inset-0 z-[5] cursor-pointer"
						/>
					)}
					<div
						inert={!isCurrent}
						className="suggestion-copy pointer-events-none absolute inset-x-0 bottom-0 z-[4] flex max-h-full flex-col items-center gap-3 px-5 pb-5 text-center sm:gap-4 sm:pb-[calc(var(--card-w)*0.032)]"
					>
						{isFinished ? null : eyebrow}
						{isFinished ? null : circle}
						<SuggestionTitle item={item} />
						<AnimatePresence initial={false} mode="popLayout">
							<motion.div
								key={status ? "status" : "facts"}
								className="flex min-h-7 max-w-full items-center justify-center"
								{...(reduceMotion ? {} : logRatingBlurSwap)}
								transition={{ duration: 0.22 }}
							>
								{status ?? <SuggestionFacts item={item} />}
							</motion.div>
						</AnimatePresence>
						<div className="pointer-events-auto flex w-full min-w-0 justify-center">
							{children}
						</div>
					</div>
					{isCurrent && soundReady ? (
						<HoverHint label={soundLabel}>
							<button
								type="button"
								aria-label={soundLabel}
								onClick={() => setMuted((value) => !value)}
								className={cn(
									"absolute top-4 right-4 z-[4] inline-flex size-11 cursor-pointer items-center justify-center rounded-full bg-absolute-black/55 text-pure-white outline-none sm:top-5 sm:right-5",
									"fade-in animate-in duration-300 motion-reduce:animate-none",
									"transition-transform ease-out focus-visible:ring-2 focus-visible:ring-pure-white active:scale-[0.96]",
								)}
							>
								{muted ? (
									<VolumeXmarkGlyph18 aria-hidden />
								) : (
									<VolumeUpGlyph18 aria-hidden />
								)}
							</button>
						</HoverHint>
					) : null}
				</>
			) : null}
		</article>
	);
}
