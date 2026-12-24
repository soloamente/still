"use client";

import { GamepadGlyph18 } from "@still/ui/icons/nucleo-ui/GamepadGlyph18";
import { PlusGlyph18 } from "@still/ui/icons/nucleo-ui/PlusGlyph18";
import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import { useState } from "react";

import { useGameQuickLog } from "@/components/games/game-quick-log-sheet";
import {
	EPISODE_GLASS_BUTTON_CLASSNAME,
	EpisodePicture,
} from "@/components/tv/episode-picture";
import { HoverHint } from "@/components/ui/hover-hint";
import { cataloguePosterHoverShellClassName } from "@/lib/catalogue-poster-hover";
import { gamePlayedLine } from "@/lib/game-log-caption";
import type { GamePlayingEntry } from "@/lib/games-for-you-client";
import { igdbPosterDisplayUrl } from "@/lib/igdb-image-url";

/** The game's own wordmark, or its name when there is none. */
function GameWordmark({ title, url }: { title: string; url: string | null }) {
	const [hasFailed, setHasFailed] = useState(false);
	if (!url || hasFailed) return title;
	return (
		// biome-ignore lint/performance/noImgElement: a logo of unknown shape, sized by the CDN.
		<img
			src={url}
			alt={title}
			loading="lazy"
			decoding="async"
			draggable={false}
			onError={() => setHasFailed(true)}
			className="h-16 w-auto max-w-[min(11rem,100%)] object-contain object-[left_bottom]"
		/>
	);
}

/** One game in Playing: its art and wordmark, and how long they've been at it. */
export function GamesPlayingTile({
	entry,
	priority,
	onSaved,
}: {
	entry: GamePlayingEntry;
	priority: boolean;
	onSaved: () => void;
}) {
	const openGameQuickLog = useGameQuickLog((s) => s.open);
	const played = gamePlayedLine(entry.hours, entry.platform);
	const pictureUrl =
		entry.backdropUrl ??
		(entry.coverUrl ? igdbPosterDisplayUrl(entry.coverUrl) : null);

	return (
		<div
			className={cn(
				cataloguePosterHoverShellClassName(),
				"w-[min(20rem,82vw)] shrink-0 sm:w-[clamp(21rem,24vw,30rem)]",
			)}
		>
			<Link
				href={`/games/${entry.igdbId}`}
				aria-label={played ? `${entry.title}, ${played}` : entry.title}
				className="block rounded-[1.5rem] outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-4 focus-visible:ring-offset-background"
			>
				<EpisodePicture
					src={pictureUrl}
					title={<GameWordmark title={entry.title} url={entry.logoUrl} />}
					meta={played}
					shape="wide"
					emptyIcon={GamepadGlyph18}
					priority={priority}
				/>
			</Link>
			{/* Same box as the picture, so the button keeps its corner. */}
			<div className="pointer-events-none absolute inset-0 *:pointer-events-auto">
				<HoverHint label="Update hours">
					<button
						type="button"
						onClick={() =>
							openGameQuickLog({
								gameId: entry.igdbId,
								title: entry.title,
								coverUrl: entry.coverUrl,
								platforms: entry.platforms,
								existingLog: entry.log,
								onSuccess: onSaved,
							})
						}
						aria-label={`Update hours for ${entry.title}`}
						className={cn(
							"absolute right-4 bottom-4 z-30",
							EPISODE_GLASS_BUTTON_CLASSNAME,
						)}
					>
						<PlusGlyph18 aria-hidden className="size-4" />
					</button>
				</HoverHint>
			</div>
		</div>
	);
}
