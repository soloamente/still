"use client";

import { CheckGlyph12 } from "@still/ui/icons/nucleo-ui/CheckGlyph12";
import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { EpisodeEdge } from "@/components/home/episode-edge";
import {
	EPISODE_GLASS_BUTTON_CLASSNAME,
	EpisodePicture,
	NetworkLogo,
} from "@/components/tv/episode-picture";
import { HoverHint } from "@/components/ui/hover-hint";
import { cataloguePosterHoverShellClassName } from "@/lib/catalogue-poster-hover";
import { continueWatchingSeasonLeftLabel } from "@/lib/continue-watching-season-progress";
import {
	continueWatchingMeta,
	episodeNight,
	episodeNightLabel,
	finishesSeason,
	hasEpisodeAired,
} from "@/lib/episode-night";
import {
	deleteTvWatchEpisode,
	postTvWatchMarkEpisode,
} from "@/lib/still-api-fetch";
import { tmdbPosterUrlFromPath } from "@/lib/tmdb-poster-url";
import { toast } from "@/lib/toast";
import type {
	TvWatchBundle,
	TvWatchNextEpisode,
	TvWatchShowSummary,
} from "@/lib/tv-watch-types";

/** Checks one episode off, then offers Undo, or the show page once a season is finished. */
function WatchedButton({
	watchId,
	show,
	next,
	onChange,
	onKeyboardMark,
}: {
	watchId: string;
	show: TvWatchShowSummary;
	next: TvWatchNextEpisode;
	onChange: (bundle: TvWatchBundle) => void;
	/** The button usually goes away once marked, so keyboard focus needs a new home. */
	onKeyboardMark: () => void;
}) {
	const router = useRouter();
	const [saving, setSaving] = useState(false);
	const { seasonNumber, episodeNumber } = next;
	const art = {
		title: show.title,
		posterUrl: tmdbPosterUrlFromPath(show.posterPath, "w500"),
	};

	async function undo() {
		const result = await deleteTvWatchEpisode(
			watchId,
			seasonNumber,
			episodeNumber,
		).catch(() => null);
		if (!result?.data) throw new Error("Episode undo failed");
		onChange(result.data);
		// The message outlives this tile, so the rail may have reloaded or gone by now.
		router.refresh();
	}

	async function markWatched(fromKeyboard: boolean) {
		setSaving(true);
		const result = await postTvWatchMarkEpisode(
			watchId,
			seasonNumber,
			episodeNumber,
		).catch(() => null);
		setSaving(false);
		if (!result?.data) {
			toast.failed("Couldn't mark the episode.", () => markWatched(false));
			return;
		}
		onChange(result.data);
		if (fromKeyboard) onKeyboardMark();

		// A finished season is also written to the diary. Unchecking the episode
		// would leave that entry behind, so this links to the show instead of Undo.
		if (finishesSeason(next, result.data.nextEpisode)) {
			toast.success(`Season ${seasonNumber} finished. It's in your diary.`, {
				art,
				action: {
					label: "Open show",
					href: `/tv/${show.tmdbId}`,
				},
			});
			return;
		}
		toast.undoable(`Episode ${episodeNumber} watched`, {
			art,
			undo,
			undone: `Episode ${episodeNumber} is unwatched again`,
			failed: "Couldn't undo. Open the show to change it.",
		});
	}

	return (
		<HoverHint label="Mark watched">
			<button
				type="button"
				disabled={saving}
				onClick={(event) => void markWatched(event.detail === 0)}
				aria-label={`Mark ${show.title} season ${seasonNumber} episode ${episodeNumber} watched`}
				className={cn(
					"absolute right-4 bottom-4 z-30",
					EPISODE_GLASS_BUTTON_CLASSNAME,
				)}
			>
				<CheckGlyph12 aria-hidden className="size-4" />
			</button>
		</HoverHint>
	);
}

/** One show in Continue watching: a picture of the next episode, and where it stands. */
export function ContinueWatchingTile({
	bundle,
	show,
	today,
	priority,
	onChange,
}: {
	bundle: TvWatchBundle;
	show: TvWatchShowSummary;
	/** The viewer's calendar day, `YYYY-MM-DD`. */
	today: string;
	priority: boolean;
	onChange: (bundle: TvWatchBundle) => void;
}) {
	const linkRef = useRef<HTMLAnchorElement>(null);
	const next = bundle.nextEpisode;
	const night = episodeNight(next, today);
	const label =
		episodeNightLabel(night) ?? continueWatchingSeasonLeftLabel(bundle);
	// Episodes that haven't aired often have no picture yet.
	const pictureUrl = tmdbPosterUrlFromPath(
		next?.stillPath || show.backdropPath || show.posterPath,
		"w780",
	);
	const canMark = hasEpisodeAired(next, today);
	const name = [
		show.title,
		next ? `season ${next.seasonNumber}, episode ${next.episodeNumber}` : null,
		// A name like "Episode 4" would only repeat the number.
		/^episode \d+$/i.test(next?.episodeName ?? "") ? null : next?.episodeName,
		label,
	]
		.filter(Boolean)
		.join(", ");

	return (
		<div
			className={cn(
				cataloguePosterHoverShellClassName(),
				"w-[min(17rem,72vw)] shrink-0 sm:w-[clamp(17rem,15vw,23rem)]",
			)}
		>
			<Link
				ref={linkRef}
				href={`/tv/${show.tmdbId}`}
				aria-label={name}
				className="block rounded-[1.5rem] outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-4 focus-visible:ring-offset-background"
			>
				<div className="relative">
					<EpisodePicture
						src={pictureUrl}
						title={show.title}
						meta={next ? continueWatchingMeta(next, label) : label}
						topLeft={<NetworkLogo path={show.networkLogoPath} />}
						priority={priority}
					/>
					<EpisodeEdge night={night} posterUrl={pictureUrl} />
				</div>
			</Link>
			{canMark && next && bundle.watch ? (
				// Same box as the picture, so the button keeps its corner.
				<div className="pointer-events-none absolute inset-0 *:pointer-events-auto">
					<WatchedButton
						watchId={bundle.watch.id}
						show={show}
						next={next}
						onChange={onChange}
						onKeyboardMark={() => linkRef.current?.focus()}
					/>
				</div>
			) : null}
		</div>
	);
}
