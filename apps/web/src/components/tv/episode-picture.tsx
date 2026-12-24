"use client";

import { TvGlyph18 } from "@still/ui/icons/nucleo-ui/TvGlyph18";
import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import {
	type ComponentType,
	type CSSProperties,
	type ReactNode,
	useState,
} from "react";

import { tmdbPosterUrlFromPath } from "@/lib/tmdb-poster-url";
import { useSearchDialogPeoplePortraitScrimColor } from "@/lib/use-search-dialog-people-portrait-scrim-color";
import "./episode-picture.css";

/** Round button in the bottom right corner of an {@link EpisodePicture}. */
export const EPISODE_GLASS_BUTTON_CLASSNAME =
	"episode-glass flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none transition-[transform,background-color,color] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-pure-white active:scale-[0.96] disabled:cursor-default disabled:opacity-60 motion-reduce:transition-none";

/** The channel or service a show belongs to, in white. */
export function NetworkLogo({ path }: { path: string | null | undefined }) {
	const [hasFailed, setHasFailed] = useState(false);
	const url = tmdbPosterUrlFromPath(path, "w185");
	if (!url || hasFailed) return null;
	return (
		// biome-ignore lint/performance/noImgElement: a small logo of unknown width, sized by the CDN.
		<img
			src={url}
			alt=""
			loading="lazy"
			draggable={false}
			onError={() => setHasFailed(true)}
			className="h-5 w-auto max-w-20 object-contain object-left brightness-0 invert"
		/>
	);
}

/** One episode as a picture, with a title and one quiet line over its foot. */
export function EpisodePicture({
	src,
	title,
	meta,
	titleAs: Title = "p",
	topLeft,
	topRight,
	isDimmed = false,
	isPicked = false,
	priority = false,
	shape = "still",
	emptyIcon: EmptyIcon = TvGlyph18,
	children,
}: {
	src: string | null;
	/** Text, or a wordmark that carries the name as its alt text. */
	title: ReactNode;
	meta: string | null;
	titleAs?: "p" | "h3";
	topLeft?: ReactNode;
	topRight?: ReactNode;
	/** Already watched. */
	isDimmed?: boolean;
	isPicked?: boolean;
	priority?: boolean;
	/** `wide` is as tall as `still` in a row, and longer: key art of a game. */
	shape?: "still" | "wide";
	/** Shown when there is no picture. */
	emptyIcon?: ComponentType<{ className?: string }>;
	/** The corner button. Leave out when it has to sit beside a link instead. */
	children?: ReactNode;
}) {
	// Sampled once the picture itself has loaded, so a long season doesn't fetch every episode.
	const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
	const sampled = useSearchDialogPeoplePortraitScrimColor(loadedSrc);
	return (
		<div
			className="episode-picture"
			data-shape={shape}
			data-picked={isPicked ? "" : undefined}
			data-sampled={sampled ? "" : undefined}
			style={
				sampled ? ({ "--episode-sample": sampled } as CSSProperties) : undefined
			}
		>
			{src ? (
				<Image
					src={src}
					alt=""
					fill
					unoptimized
					priority={priority}
					draggable={false}
					onLoad={() => setLoadedSrc(src)}
					className={cn(
						"object-cover transition-opacity duration-200 ease-out motion-reduce:transition-none",
						isDimmed && "opacity-50",
					)}
				/>
			) : (
				<span aria-hidden>
					<EmptyIcon className="absolute inset-0 m-auto size-7 opacity-50" />
				</span>
			)}
			<div aria-hidden className="episode-picture-shade" />
			<div className="absolute inset-x-5 top-5 flex items-start justify-between gap-3">
				<div className="min-w-0">{topLeft}</div>
				{topRight}
			</div>
			{/* The right side is kept clear for the corner button. */}
			<div className="absolute right-[4.25rem] bottom-5 left-5">
				<Title className="line-clamp-2 text-balance font-medium text-lg leading-tight tracking-tight">
					{title}
				</Title>
				{meta ? (
					<p className="mt-1 truncate font-medium text-[0.8125rem] text-pure-white/75 tabular-nums leading-snug">
						{meta}
					</p>
				) : null}
			</div>
			{children ? (
				<div className="absolute right-4 bottom-4">{children}</div>
			) : null}
		</div>
	);
}
