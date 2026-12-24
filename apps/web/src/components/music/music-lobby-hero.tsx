"use client";

import { Button, buttonVariants } from "@still/ui/components/button";
import { ShimmerBone } from "@still/ui/components/skeleton-shimmer";
import { cn } from "@still/ui/lib/utils";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { SuggestionBleed } from "@/components/home/suggestion-bleed";
import { CoverImage, PlayingBars } from "@/components/music/album-sleeve";
import { DiscCanvas } from "@/components/music/disc-canvas";
import { LogPlayingButton } from "@/components/music/log-playing";
import { ProviderMark } from "@/components/music/music-marks";
import {
	PreviewIcon,
	startPreview,
	usePreviewView,
} from "@/components/music/preview-button";
import { heroCardTone, suggestionToneStyle } from "@/lib/hero-card-tone";
import { controlCider, useHasCider } from "@/lib/music/cider";
import { joinCider, refreshCider } from "@/lib/music/cider-player";
import { useMusicResource } from "@/lib/music/music-client";
import { musicCoverUrl } from "@/lib/music/music-cover";
import { formatReleaseDate } from "@/lib/music/music-format";
import {
	type AlbumCard,
	type AlbumPick,
	type NowListening,
	PROVIDER_NAMES,
} from "@/lib/music/music-types";
import {
	playAlbumPreview,
	togglePreview,
	usePreviewPlayer,
} from "@/lib/music/preview-player";
import { useDiscHeaderTone } from "@/lib/music/use-disc-header-tone";
import { useMusicPageTint } from "@/lib/music/use-music-page-tint";
import { useMyListening, usePlayingAlbum } from "@/lib/music/use-my-listening";
import { toast } from "@/lib/toast";
import { useSearchDialogPeoplePortraitScrimColor } from "@/lib/use-search-dialog-people-portrait-scrim-color";
import { useSuggestionRow } from "@/lib/use-suggestion-row";

import "@/components/home/suggestion-cards.css";

/** Starts a little way in, so there are discs on both sides. */
const START_INDEX = 2;

/** Popular albums, newest first: brand new ones rarely have a clip to play. */
function newestFirst(albums: AlbumPick[]): AlbumPick[] {
	return albums
		.filter((album) => album.coverUrl)
		.sort((a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? ""));
}

/** One disc in the row: a popular album, or the song playing on a service. */
type HeroDisc =
	| { kind: "album"; coverUrl: string | null; album: AlbumPick }
	| {
			kind: "listening";
			coverUrl: string | null;
			now: NowListening;
			album: AlbumCard | null;
	  };

function DiscSlot({
	disc,
	index,
	isCurrent,
	onSelect,
}: {
	disc: HeroDisc;
	index: number;
	isCurrent: boolean;
	onSelect: (index: number) => void;
}) {
	const view = usePreviewView(disc.album?.id ?? "", "album");
	const { title, artistName } = disc.kind === "album" ? disc.album : disc.now;
	const name = `${title} by ${artistName}`;
	const isListening = disc.kind === "listening";
	const isPlaying = isListening ? disc.now.isPlaying : view === "playing";
	const canPlay = !isListening || disc.now.provider === "cider";
	const action = canPlay ? `${isPlaying ? "Pause" : "Play"} ${name}` : name;
	return (
		<div data-suggestion-slot="" className="disc-slot">
			<button
				type="button"
				// The row takes the arrow keys; only the centred disc is a stop.
				tabIndex={isCurrent ? 0 : -1}
				aria-label={isCurrent ? action : `Show ${name}`}
				onClick={() => onSelect(index)}
				className="disc-button"
			>
				<span className="disc-flat">
					<CoverImage coverUrl={disc.coverUrl} size={500} priority />
				</span>
			</button>
		</div>
	);
}

const GHOST_PILL = cn(
	buttonVariants({ variant: "ghost", size: "pill-lg" }),
	"bg-foreground/10 text-foreground [@media(hover:hover)]:hover:bg-foreground/15",
);
const SOLID_PILL =
	"min-w-40 bg-foreground text-background [@media(hover:hover)]:hover:bg-foreground/90";

function CaptionText({ title, detail }: { title: string; detail: string }) {
	return (
		<>
			<h2 className="truncate pb-1 font-semibold text-3xl text-foreground leading-tight tracking-tight md:text-5xl">
				{title}
			</h2>
			<p className="mt-1 truncate text-base text-foreground/75 md:text-lg">
				{/* Keeps its line when a service sends no artist. */}
				{detail || "\u00a0"}
			</p>
		</>
	);
}

const songKey = (now: NowListening) => `${now.title}|${now.artistName}`;
/** How far the title moves, the way the discs roll. */
const TITLE_SHIFT = 56;

/**
 * The line above the title. Once a song has a disc, every caption keeps this
 * room: without it the catalogue below jumps when the row moves to an album.
 * Spotify's is taller, for the whole cover when there is no print for the disc.
 */
function statusSlot(discs: HeroDisc[]): string | null {
	const song = discs.find((disc) => disc.kind === "listening");
	if (song?.kind !== "listening") {
		const hasReason = discs.some(
			(disc) => disc.kind === "album" && disc.album.reason,
		);
		return hasReason ? "h-7" : null;
	}
	return song.now.provider === "spotify" ? "h-14" : "h-7";
}

/** What the person is playing. The player under the page has the controls. */
function ListeningCaption({
	disc,
	slot,
}: {
	disc: Extract<HeroDisc, { kind: "listening" }>;
	slot: string | null;
}) {
	const { now, album } = disc;
	const service = PROVIDER_NAMES[now.provider];
	const albumId = now.albumId ?? album?.id;
	const shift = useReducedMotion() ? 0 : TITLE_SHIFT;
	return (
		<div className="relative mx-auto flex max-w-2xl flex-col items-center px-6 pb-8 text-center">
			<div
				className={cn(
					"flex items-center justify-center gap-2 pb-2 font-medium text-foreground/75 text-sm",
					slot,
				)}
			>
				{!disc.coverUrl && now.coverUrl ? (
					<span className="mr-1 size-12 overflow-hidden rounded-[4px]">
						<CoverImage coverUrl={now.coverUrl} size={250} />
					</span>
				) : null}
				<ProviderMark provider={now.provider} />
				{now.isPlaying ? "Listening now" : "Paused"}
				<PlayingBars isPlaying={now.isPlaying} />
			</div>
			<AnimatePresence mode="wait" initial={false}>
				<motion.div
					key={songKey(now)}
					initial={{ opacity: 0, x: shift }}
					animate={{
						opacity: 1,
						x: 0,
						transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] },
					}}
					exit={{
						opacity: 0,
						x: -shift,
						transition: { duration: 0.26, ease: "easeIn" },
					}}
					className="w-full"
				>
					<CaptionText
						title={now.title}
						detail={[now.artistName, now.albumTitle]
							.filter(Boolean)
							.join(" · ")}
					/>
				</motion.div>
			</AnimatePresence>
			<div className="-mx-4 mt-5 flex min-h-12 items-center justify-center gap-2 sm:gap-2.5">
				<LogPlayingButton
					key={`log|${songKey(now)}`}
					song={now}
					className={cn(GHOST_PILL, "min-w-28 max-sm:px-3")}
				/>
				{now.url && now.provider !== "cider" ? (
					<a
						href={now.url}
						target="_blank"
						rel="noreferrer"
						className={cn(buttonVariants({ size: "pill-lg" }), SOLID_PILL)}
					>
						Open on {service}
					</a>
				) : null}
				{albumId ? (
					<Link
						href={`/music/albums/${albumId}`}
						// Three buttons would wrap, and a second line moves the page.
						className={cn(GHOST_PILL, "max-sm:hidden")}
					>
						Open album
					</Link>
				) : null}
			</div>
		</div>
	);
}

/** Why this album is in the row. Every disc says something, or none does. */
function reasonText({ reason }: AlbumPick): string {
	if (!reason) return "Popular right now";
	return reason.kind === "artist"
		? `More from ${reason.name}, who you like`
		: `Because you like ${reason.name}`;
}

function DiscCaption({
	album,
	slot,
	isPersonal,
}: {
	album: AlbumPick;
	isPersonal: boolean;
	slot: string | null;
}) {
	const view = usePreviewView(album.id, "album");
	const isLoaded = view === "playing" || view === "paused";
	const hasCider = useHasCider();
	return (
		<div className="relative mx-auto flex max-w-2xl flex-col items-center px-6 pb-8 text-center">
			{slot ? (
				<p
					className={cn(
						"flex items-end justify-center pb-2 font-medium text-foreground/75 text-sm",
						slot,
					)}
				>
					<span className="truncate">
						{isPersonal ? reasonText(album) : null}
					</span>
				</p>
			) : null}
			<motion.div
				key={album.id}
				initial={{ opacity: 0 }}
				animate={{ opacity: 1 }}
				transition={{ duration: 0.2, ease: "easeOut" }}
				className="w-full"
			>
				<CaptionText
					title={album.title}
					detail={[album.artistName, formatReleaseDate(album.releaseDate)]
						.filter(Boolean)
						.join(" · ")}
				/>
			</motion.div>
			<div className="mt-5 flex min-h-12 items-center gap-2.5">
				<Button
					size="pill-lg"
					className={SOLID_PILL}
					aria-busy={view === "loading" || undefined}
					onClick={() =>
						isLoaded
							? togglePreview()
							: startPreview(() => playAlbumPreview(album))
					}
				>
					<PreviewIcon view={view} />
					{view === "playing"
						? "Pause"
						: isLoaded || hasCider
							? "Play"
							: "Play preview"}
				</Button>
				<Link href={`/music/albums/${album.id}`} className={GHOST_PILL}>
					Open album
				</Link>
			</div>
		</div>
	);
}

function HeroSkeleton() {
	return (
		<section className="disc-row" aria-busy="true" aria-label="Albums for you">
			<div className="disc-stage flex items-center justify-center">
				<ShimmerBone className="size-[var(--disc)] rounded-full" />
			</div>
			<div className="flex flex-col items-center px-6 pb-8">
				<ShimmerBone className="h-10 w-72 max-w-full rounded-full md:h-14" />
				<ShimmerBone className="mt-2 h-6 w-48 rounded-full" />
				<ShimmerBone className="mt-5 h-12 w-72 max-w-full rounded-full" />
			</div>
		</section>
	);
}

function useDiscTone(disc: HeroDisc | undefined): string | null {
	return heroCardTone(
		useSearchDialogPeoplePortraitScrimColor(musicCoverUrl(disc?.coverUrl, 250)),
	);
}

function DiscRow({
	discs,
	onListeningChange,
}: {
	discs: HeroDisc[];
	/** Asks the service again, right after it was told to do something. */
	onListeningChange: () => Promise<void>;
}) {
	const reduceMotion = useReducedMotion() ?? false;
	const railRef = useRef<HTMLDivElement>(null);
	const [start] = useState(() => Math.min(START_INDEX, discs.length - 1));
	const [activeIndex, setActiveIndex] = useState(start);
	const [hasMoved, setHasMoved] = useState(false);
	const [is3d, setIs3d] = useState(false);
	const order = useMemo(
		() => Array.from({ length: discs.length }, (_, index) => index),
		[discs.length],
	);

	const playingId = usePreviewPlayer(({ status, queue, index }) =>
		status === "idle" ? null : (queue[index]?.albumId ?? null),
	);
	const isPlaying = usePreviewPlayer(({ status }) => status === "playing");
	const isClip = usePreviewPlayer(({ source }) => source === "preview");
	const playingIndex = discs.findIndex(
		(disc) => disc.kind === "album" && disc.album.id === playingId,
	);
	const listeningIndex = discs.findIndex(
		(disc) => disc.kind === "listening" && disc.now.isPlaying,
	);
	const songIndex = discs.findIndex(({ kind }) => kind === "listening");
	const songDisc = discs[songIndex];
	const slot = statusSlot(discs);
	const spinningIndex =
		isPlaying && playingIndex >= 0 ? playingIndex : listeningIndex;

	function settle(index: number) {
		setHasMoved(true);
		setActiveIndex(index);
		const disc = discs[index];
		// Like changing the disc: the music carries on with the new album. Only for
		// clips: looking around must not cut off a whole song in Cider.
		if (
			isClip &&
			disc?.kind === "album" &&
			isPlaying &&
			playingIndex >= 0 &&
			playingIndex !== index
		) {
			startPreview(() => playAlbumPreview(disc.album));
		}
	}

	const { nearestId, goToId, onKeyDown, onClickCapture } = useSuggestionRow({
		railRef,
		order,
		activeId: activeIndex,
		patronMoved: hasMoved,
		reduceMotion,
		onSettle: settle,
	});

	// Something from this row was started elsewhere on the page: show it.
	useEffect(() => {
		if (playingIndex >= 0) setActiveIndex(playingIndex);
	}, [playingIndex]);

	const shown = discs[nearestId ?? activeIndex] ?? discs[0];
	const tone = useDiscTone(shown);
	// The header takes its colour once the row rests, not mid-scroll.
	useDiscHeaderTone(railRef, useDiscTone(discs[activeIndex]));

	async function toggleSong(now: NowListening) {
		try {
			await controlCider("toggle");
			joinCider(now, true);
			await Promise.all([refreshCider(), onListeningChange()]);
		} catch {
			toast.failed("Couldn't reach Cider", () => void toggleSong(now));
		}
	}

	function select(index: number) {
		if (index !== nearestId) return goToId(index);
		const disc = discs[index];
		if (disc?.kind === "listening") {
			if (disc.now.provider === "cider") void toggleSong(disc.now);
			return;
		}
		if (!disc) return;
		if (playingId === disc.album.id) togglePreview();
		else startPreview(() => playAlbumPreview(disc.album));
	}

	return (
		<section
			aria-label="Albums for you"
			aria-roledescription="carousel"
			className="disc-row"
			data-3d={is3d || undefined}
			onKeyDown={onKeyDown}
			onClickCapture={onClickCapture}
			style={suggestionToneStyle(tone)}
		>
			<div aria-hidden className="suggestion-tint" />
			<div className="disc-stage">
				<DiscCanvas
					covers={discs.map(({ coverUrl }) => coverUrl)}
					swap={
						songDisc?.kind === "listening"
							? { index: songIndex, key: songKey(songDisc.now) }
							: null
					}
					railRef={railRef}
					startIndex={start}
					spinningIndex={spinningIndex >= 0 ? spinningIndex : null}
					isStill={reduceMotion}
					onReadyChange={setIs3d}
				/>
				{/* biome-ignore lint/a11y/useSemanticElements: a fieldset is for form controls. */}
				<div
					ref={railRef}
					className="disc-rail focus-visible:outline-2 focus-visible:outline-foreground focus-visible:-outline-offset-2"
					data-lenis-prevent-horizontal
					// biome-ignore lint/a11y/noNoninteractiveTabindex: the row scrolls with the arrow keys.
					tabIndex={0}
					role="group"
					aria-label="Albums for you. Use the left and right arrow keys."
				>
					<div className="disc-track">
						{discs.map((disc, index) => (
							<DiscSlot
								key={disc.kind === "album" ? disc.album.id : "listening"}
								disc={disc}
								index={index}
								isCurrent={index === nearestId}
								onSelect={select}
							/>
						))}
					</div>
				</div>
			</div>
			{shown?.kind === "listening" ? (
				<ListeningCaption disc={shown} slot={slot} />
			) : shown ? (
				<DiscCaption
					album={shown.album}
					slot={slot}
					isPersonal={discs.some(
						(disc) => disc.kind === "album" && disc.album.reason,
					)}
				/>
			) : null}
		</section>
	);
}

/** Long enough for most answers, short enough that nobody waits on a service. */
const LISTENING_WAIT_MS = 1_500;

/**
 * The song to give a disc. It stays, paused, after the music stops: a disc that
 * vanished would move the row under the pointer.
 */
function useListeningDisc(isSignedIn: boolean) {
	const { now, isSettled, refresh } = useMyListening(isSignedIn);
	const [last, setLast] = useState<NowListening | null>(null);
	const [hasWaited, setHasWaited] = useState(false);
	useEffect(() => {
		if (now) setLast(now);
	}, [now]);
	useEffect(() => {
		const timer = setTimeout(() => setHasWaited(true), LISTENING_WAIT_MS);
		return () => clearTimeout(timer);
	}, []);
	const shown = now ?? (last && { ...last, isPlaying: false });
	const album = usePlayingAlbum(shown);
	const disc: Extract<HeroDisc, { kind: "listening" }> | null = shown && {
		kind: "listening",
		now: shown,
		album,
		// Spotify's covers may not be cut into a circle: its discs get the
		// archive's picture of the same album, or stay bare.
		coverUrl:
			shown.provider === "spotify"
				? (album?.coverUrl ?? null)
				: (shown.coverUrl ?? album?.coverUrl ?? null),
	};
	const isPlayerIdle = usePreviewPlayer(({ status }) => status === "idle");
	useEffect(() => {
		if (now?.provider === "cider" && isPlayerIdle) joinCider(now);
	}, [now, isPlayerIdle]);
	return { disc, isReady: isSettled || hasWaited, refresh };
}

/**
 * The top of `/music`: what you're listening to and albums picked from
 * your scores, hearts and saves, as a row of big discs. While a preview plays its disc spins and the page takes the
 * cover's colour.
 */
export function MusicLobbyHero({ isSignedIn }: { isSignedIn: boolean }) {
	const { data, status } = useMusicResource<{
		albums: AlbumPick[];
		isPersonal: boolean;
	}>("for-you?limit=12");
	const listening = useListeningDisc(isSignedIn);
	const playing = listening.disc?.now.isPlaying ? listening.disc : null;
	useMusicPageTint(playing && (playing.now.coverUrl ?? playing.coverUrl));
	const albums = useMemo(
		() =>
			// The server put the best ones for this person first.
			(data?.isPersonal ? data.albums : newestFirst(data?.albums ?? [])).map(
				(album): HeroDisc => ({
					kind: "album",
					coverUrl: album.coverUrl,
					album,
				}),
			),
		[data],
	);
	const discs = listening.disc
		? [
				...albums.slice(0, START_INDEX),
				listening.disc,
				...albums.slice(START_INDEX),
			]
		: albums;
	const isLoading = status === "loading" || !listening.isReady;
	if (discs.length === 0 && !isLoading) return null;
	return (
		<SuggestionBleed>
			{isLoading ? (
				<HeroSkeleton />
			) : (
				// A new row when a song joins, so it opens on that song.
				<DiscRow
					key={listening.disc ? "listening" : "albums"}
					discs={discs}
					onListeningChange={listening.refresh}
				/>
			)}
		</SuggestionBleed>
	);
}
