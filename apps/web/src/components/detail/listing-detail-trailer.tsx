"use client";

import IconMediaPlayFilled from "@still/ui/icons/media-play-filled";
import { cn } from "@still/ui/lib/utils";
import { motion } from "motion/react";
import {
	type MouseEvent,
	useCallback,
	useEffect,
	useMemo,
	useState,
} from "react";

import {
	type TheaterItem,
	TheaterPlayer,
	type TheaterRequest,
} from "@/components/detail/theater-player";
import { DetailIconTooltip } from "@/components/movie/detail-icon-tooltip";
import {
	DETAIL_MOTION_PRESSABLE_CLASS,
	useDetailActionMotion,
} from "@/lib/detail-action-motion";
import { buildListingTrailerPlayerSrc } from "@/lib/listing-trailer-embed-src";
import {
	fetchMovieTrailer,
	fetchTvTrailer,
	isFetchAbortError,
} from "@/lib/still-api-fetch";

export type ListingDetailTrailerKind = "movie" | "tv";

/** A trailer on a video site, or a file we can play ourselves. */
export type TrailerVideo =
	| { kind: "site"; site: string; key: string }
	| { kind: "file"; url: string };

type TrailerRow = { trailerKey: string; trailerSite: string };

async function fetchListingTrailer(
	listingKind: ListingDetailTrailerKind,
	tmdbId: number,
	signal?: AbortSignal,
): Promise<TrailerRow | null> {
	if (listingKind === "movie") return fetchMovieTrailer(tmdbId, { signal });
	return fetchTvTrailer(tmdbId, { signal });
}

/** Loads TMDb trailer metadata for listing detail hero actions. */
export function useListingTrailer(
	listingKind: ListingDetailTrailerKind,
	tmdbId: number,
) {
	const [trailer, setTrailer] = useState<TrailerRow | null>(null);
	const [ready, setReady] = useState(false);

	useEffect(() => {
		const controller = new AbortController();
		setTrailer(null);
		setReady(false);
		void fetchListingTrailer(listingKind, tmdbId, controller.signal)
			.then((row) => {
				if (controller.signal.aborted) return;
				setTrailer(row);
				setReady(true);
			})
			.catch((error: unknown) => {
				// Effect cleanup aborts fetch — must not surface as an unhandled rejection.
				if (isFetchAbortError(error, controller.signal)) return;
				setTrailer(null);
				setReady(true);
			});
		return () => controller.abort();
	}, [listingKind, tmdbId]);

	/** Stable while the trailer is the same, so the button can preload its still. */
	const video = useMemo<TrailerVideo | null>(
		() =>
			trailer
				? {
						kind: "site",
						site: trailer.trailerSite,
						key: trailer.trailerKey,
					}
				: null,
		[trailer],
	);

	return { trailer: video, ready };
}

function trailerItem(video: TrailerVideo, title: string): TheaterItem | null {
	if (video.kind === "file") {
		const isStream = new URL(video.url).pathname
			.toLowerCase()
			.endsWith(".m3u8");
		return { kind: isStream ? "hls" : "file", url: video.url, title };
	}
	const src = buildListingTrailerPlayerSrc(
		video.site,
		video.key,
		window.location.origin,
	);
	return src ? { kind: "embed", src, title } : null;
}

/** The video's own still first: it matches what plays, and lights the room. */
function trailerStills(
	video: TrailerVideo,
	artworkUrl: string | null | undefined,
): string[] {
	const isYouTube = video.kind === "site" && video.site !== "Vimeo";
	return [
		...(isYouTube
			? [
					`https://i.ytimg.com/vi/${encodeURIComponent(video.key)}/mqdefault.jpg`,
				]
			: []),
		...(artworkUrl ? [artworkUrl] : []),
	];
}

/** Trailer button. It grows into the theater, and the theater closes back into it. */
export function ListingDetailTrailerCircleButton({
	title,
	circleClassName,
	disabled,
	video,
	artworkUrl,
	layout,
	label,
}: {
	title: string;
	circleClassName: string;
	disabled?: boolean;
	video: TrailerVideo;
	/** Poster or cover, used when the video has no still of its own. */
	artworkUrl?: string | null;
	layout?: boolean;
	/** Text pill (e.g. “Watch trailer”) instead of the icon-only circle. */
	label?: string;
}) {
	const motionProps = useDetailActionMotion();
	const [request, setRequest] = useState<TheaterRequest | null>(null);
	const closeTheater = useCallback(() => setRequest(null), []);
	const stills = useMemo(
		() => trailerStills(video, artworkUrl),
		[video, artworkUrl],
	);
	const preloadStill = () => {
		if (stills[0]) new Image().src = stills[0];
	};
	const openTheater = (event: MouseEvent<HTMLButtonElement>) => {
		const item = trailerItem(video, `${title} trailer`);
		if (item) setRequest({ item, frame: event.currentTarget, stills });
	};

	return (
		<>
			<DetailIconTooltip label={label ? null : "Trailer"}>
				<motion.button
					type="button"
					className={cn(
						circleClassName,
						DETAIL_MOTION_PRESSABLE_CLASS,
						"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
						"disabled:pointer-events-none disabled:opacity-40",
					)}
					style={motionProps.style}
					layout={layout}
					layoutId="listing-detail-trailer"
					data-primary-action
					whileHover={motionProps.hover}
					whileTap={motionProps.tap}
					transition={motionProps.buttonTransition}
					onClick={openTheater}
					onPointerEnter={preloadStill}
					onFocus={preloadStill}
					disabled={disabled}
					aria-label={`Watch trailer for ${title}`}
				>
					{label ? (
						<span>{label}</span>
					) : (
						<IconMediaPlayFilled
							size="22px"
							className="shrink-0 opacity-90"
							aria-hidden
						/>
					)}
				</motion.button>
			</DetailIconTooltip>
			<TheaterPlayer request={request} onClose={closeTheater} />
		</>
	);
}
