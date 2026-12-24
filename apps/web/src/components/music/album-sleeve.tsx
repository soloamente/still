"use client";

import { MusicGlyph18 } from "@still/ui/icons/nucleo-ui/MusicGlyph18";
import { cn } from "@still/ui/lib/utils";
import { useState } from "react";

import { type CoverSize, musicCoverUrl } from "@/lib/music/music-cover";

/** A square cover that says so when there is no picture. */
export function CoverImage({
	coverUrl,
	size = 500,
	priority = false,
	className,
}: {
	coverUrl: string | null | undefined;
	size?: CoverSize;
	priority?: boolean;
	className?: string;
}) {
	const src = musicCoverUrl(coverUrl, size);
	// Remembers which address failed, so a new cover gets its own try.
	const [failedSrc, setFailedSrc] = useState<string | null>(null);
	if (!src || failedSrc === src) {
		return (
			<span
				aria-hidden
				className={cn(
					"flex size-full items-center justify-center bg-foreground/5 text-muted-foreground",
					className,
				)}
			>
				<MusicGlyph18 className="size-1/4 max-h-10 max-w-10" />
			</span>
		);
	}
	return (
		// biome-ignore lint/performance/noImgElement: sized by the archive and cached for a year by our own route
		<img
			src={src}
			alt=""
			loading={priority ? "eager" : "lazy"}
			decoding="async"
			draggable={false}
			onError={() => setFailedSrc(src)}
			className={cn("size-full object-cover", className)}
		/>
	);
}

/** A record with the cover as its label. */
export function RecordDisc({
	coverUrl,
	isSpinning = false,
	className,
}: {
	coverUrl: string | null | undefined;
	isSpinning?: boolean;
	className?: string;
}) {
	return (
		<span
			aria-hidden
			className={cn("music-disc", className)}
			data-spinning={isSpinning || undefined}
		>
			<span className="music-disc-face">
				<span className="music-disc-label">
					<CoverImage coverUrl={coverUrl} size={250} />
				</span>
			</span>
		</span>
	);
}

/** The cover as a sleeve with its record behind it. */
export function AlbumSleeve({
	coverUrl,
	size = 500,
	record = "hover",
	isPlaying = false,
	isSpinning = isPlaying,
	priority = false,
	className,
}: {
	coverUrl: string | null | undefined;
	size?: CoverSize;
	/** `hover` looks for a `.music-tile` parent; `out` leaves the record showing. */
	record?: "hover" | "out" | "none";
	/** Slides the record out. */
	isPlaying?: boolean;
	isSpinning?: boolean;
	priority?: boolean;
	className?: string;
}) {
	return (
		<span
			className={cn("music-sleeve w-full", className)}
			data-record={record}
			data-playing={isPlaying || undefined}
		>
			{record === "none" ? null : (
				<span className="music-sleeve-disc">
					<RecordDisc coverUrl={coverUrl} isSpinning={isSpinning} />
				</span>
			)}
			<span className="music-sleeve-cover">
				<CoverImage coverUrl={coverUrl} size={size} priority={priority} />
			</span>
		</span>
	);
}

/** Three bars that move while something plays. */
export function PlayingBars({
	isPlaying = true,
	className,
}: {
	isPlaying?: boolean;
	className?: string;
}) {
	return (
		<span
			aria-hidden
			className={cn("music-bars", className)}
			data-playing={isPlaying || undefined}
		>
			<span />
			<span />
			<span />
		</span>
	);
}
