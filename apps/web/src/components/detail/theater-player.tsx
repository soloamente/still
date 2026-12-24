"use client";

import { XmarkGlyph18 } from "@still/ui/icons/nucleo-ui/XmarkGlyph18";
import { cn } from "@still/ui/lib/utils";
import {
	type RefObject,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import { TheaterControls } from "@/components/detail/theater-controls";
import { TheaterEmbedGlow } from "@/components/detail/theater-embed-glow";
import {
	TheaterGlow,
	type TheaterPoster,
} from "@/components/detail/theater-glow";
import { parseTasteHeroYouTubeEmbed } from "@/lib/home-taste-hero-youtube-embed";
import {
	isRectOnScreen,
	THEATER_ENTER_EASING,
	THEATER_EXIT_EASING,
	theaterMorphDuration,
	theaterMorphPose,
} from "@/lib/theater-morph";
import {
	type PlaybackHandle,
	theaterYouTubeSrc,
	videoPlayback,
	youTubePlayback,
} from "@/lib/theater-playback";
import { useLockDrawerScroll } from "@/lib/use-lock-drawer-scroll";
import { useSoftwareGpuRendering } from "@/lib/use-software-gpu-rendering";
import { useYouTubePlayer } from "@/lib/use-youtube-playback";
import "@/components/detail/theater-controls.css";

export type TheaterItem =
	| { kind: "hls"; url: string; title: string }
	/** A player page (YouTube, Vimeo) in a frame. */
	| { kind: "embed"; src: string; title: string }
	| { kind: "file"; url: string; title: string }
	/** Short, silent and looping. */
	| { kind: "clip"; mp4Url: string; webmUrl: string | null; title: string };

/** What was clicked: the tile or button the screen grows from. */
export type TheaterRequest = {
	item: TheaterItem;
	frame: HTMLElement;
	/** The picture already in the tile, if it has one. */
	picture?: HTMLVideoElement | HTMLImageElement | null;
	/** Pictures to show until the video plays; the first that loads is used. */
	stills?: readonly string[];
};

const POSTER_WIDTH = 640;
const POSTER_HEIGHT = 360;
const EXIT_SHARE = 0.7;
const BUTTON_BLEND_SHARE = 0.3;
/** Longer than any way back, so it only matters when the animation is stuck. */
const CLOSE_TIMEOUT_MS = 900;
const REDUCED_OPEN_MS = 150;
const REDUCED_CLOSE_MS = 100;

/** Copies the tile's current picture, cropped like `object-cover`. */
function drawPoster(
	canvas: HTMLCanvasElement,
	picture: HTMLVideoElement | HTMLImageElement,
): boolean {
	const isVideo = picture instanceof HTMLVideoElement;
	const width = isVideo ? picture.videoWidth : picture.naturalWidth;
	const height = isVideo ? picture.videoHeight : picture.naturalHeight;
	if (!width || !height) return false;
	const scale = Math.max(POSTER_WIDTH / width, POSTER_HEIGHT / height);
	const cropWidth = POSTER_WIDTH / scale;
	const cropHeight = POSTER_HEIGHT / scale;
	canvas
		.getContext("2d")
		?.drawImage(
			picture,
			(width - cropWidth) / 2,
			(height - cropHeight) / 2,
			cropWidth,
			cropHeight,
			0,
			0,
			POSTER_WIDTH,
			POSTER_HEIGHT,
		);
	return true;
}

/** Corner radius as drawn: a pill's huge value counts as half its height. */
function drawnRadius(element: HTMLElement, rect: DOMRect): number {
	const radius = Number.parseFloat(
		getComputedStyle(element).borderTopLeftRadius,
	);
	return Math.min(radius || 0, rect.width / 2, rect.height / 2);
}

/** Attaches an HLS stream; Safari plays it natively, others load hls.js. */
function useHlsSource(
	videoRef: RefObject<HTMLVideoElement | null>,
	url: string | null,
	onError: () => void,
) {
	useEffect(() => {
		const video = videoRef.current;
		if (!video || !url) return;
		if (video.canPlayType("application/vnd.apple.mpegurl")) {
			video.src = url;
			return;
		}
		let destroyed = false;
		let hls: { destroy(): void } | null = null;
		import("hls.js")
			.then(({ default: Hls }) => {
				if (destroyed) return;
				if (!Hls.isSupported()) {
					onError();
					return;
				}
				const instance = new Hls();
				instance.on(Hls.Events.ERROR, (_event, data) => {
					if (data.fatal) onError();
				});
				instance.loadSource(url);
				instance.attachMedia(video);
				hls = instance;
			})
			.catch((error: unknown) => {
				console.error("[theater] hls.js failed to load", error);
				if (!destroyed) onError();
			});
		return () => {
			destroyed = true;
			hls?.destroy();
		};
	}, [onError, url, videoRef]);
}

function ScreenVideo({
	item,
	videoRef,
	startAt,
	onReady,
	onError,
}: {
	item: Exclude<TheaterItem, { kind: "embed" }>;
	videoRef: RefObject<HTMLVideoElement | null>;
	/** Clips carry on from where the tile was. */
	startAt: number;
	onReady: () => void;
	onError: () => void;
}) {
	useHlsSource(videoRef, item.kind === "hls" ? item.url : null, onError);
	const isClip = item.kind === "clip";
	const fileUrl = item.kind === "file" ? item.url : undefined;
	return (
		<video
			ref={videoRef}
			src={fileUrl}
			// Clips come in several shapes; filling the frame matches the trailers.
			className={cn("size-full", isClip ? "object-cover" : "object-contain")}
			autoPlay
			playsInline
			loop={isClip}
			muted={isClip}
			aria-label={item.title}
			onClick={(event) => {
				const video = event.currentTarget;
				if (video.paused) void video.play().catch(() => undefined);
				else video.pause();
			}}
			onLoadedMetadata={(event) => {
				if (startAt > 0) event.currentTarget.currentTime = startAt;
			}}
			onLoadedData={onReady}
			onError={onError}
		>
			{isClip && item.webmUrl ? (
				<source src={item.webmUrl} type="video/webm" />
			) : null}
			{isClip ? (
				<source src={item.mp4Url} type="video/mp4" onError={onError} />
			) : null}
			<track kind="captions" />
		</video>
	);
}

/** Opens from the tile and returns `close`, which plays the way back. */
function useTheaterMotion(
	request: TheaterRequest,
	onClosed: () => void,
	onClosing: () => void,
) {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const roomRef = useRef<HTMLDivElement>(null);
	const screenRef = useRef<HTMLDivElement>(null);
	const isClosingRef = useRef(false);

	useLayoutEffect(() => {
		const dialog = dialogRef.current;
		const room = roomRef.current;
		const screen = screenRef.current;
		if (!dialog || !room || !screen) return;
		if (!dialog.open) dialog.showModal();
		// Not on Close, or Space would shut the video instead of pausing it.
		dialog.focus({ preventScroll: true });
		const { frame, picture } = request;
		const reduced = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;
		const from = frame.getBoundingClientRect();
		const to = screen.getBoundingClientRect();
		const duration = reduced ? REDUCED_OPEN_MS : theaterMorphDuration(from, to);
		const screenRadius = drawnRadius(screen, to);
		const animations = [
			room.animate([{ opacity: 0 }, { opacity: 1 }], {
				duration,
				easing: "ease-out",
			}),
			screen.animate(
				reduced
					? [{ opacity: 0 }, { opacity: 1 }]
					: [
							{ ...theaterMorphPose(from, to, drawnRadius(frame, from)) },
							{
								translate: "0px 0px",
								scale: "1",
								clipPath: `inset(0px 0px round ${screenRadius}px)`,
							},
						],
				{ duration, easing: reduced ? "ease-out" : THEATER_ENTER_EASING },
			),
			// A button looks nothing like the screen, so it turns into it quickly.
			...(picture || reduced
				? []
				: [
						screen.animate([{ opacity: 0 }, { opacity: 1 }], {
							duration: duration * BUTTON_BLEND_SHARE,
							easing: "ease-out",
						}),
					]),
		];
		// The picture has left its tile; it comes back when the screen lands.
		const previousOpacity = frame.style.opacity;
		frame.style.opacity = "0";
		return () => {
			for (const animation of animations) animation.cancel();
			frame.style.opacity = previousOpacity;
		};
	}, [request]);

	const close = useCallback(() => {
		const dialog = dialogRef.current;
		const room = roomRef.current;
		const screen = screenRef.current;
		if (isClosingRef.current || !dialog || !room || !screen) return;
		isClosingRef.current = true;
		onClosing();

		const { frame, picture } = request;
		const reduced = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;
		// Start from wherever the screen is now, so closing mid-open never jumps.
		const now = getComputedStyle(screen);
		const pose = {
			translate: now.translate === "none" ? "0px 0px" : now.translate,
			scale: now.scale === "none" ? "1" : now.scale,
			clipPath:
				now.clipPath === "none"
					? `inset(0px 0px round ${now.borderTopLeftRadius})`
					: now.clipPath,
		};
		const roomOpacity = getComputedStyle(room).opacity;
		const screenOpacity = now.opacity;
		for (const animation of screen.getAnimations()) animation.cancel();
		for (const animation of room.getAnimations()) animation.cancel();
		const to = screen.getBoundingClientRect();
		const tile = frame.getBoundingClientRect();
		const canReturn =
			!reduced &&
			frame.isConnected &&
			isRectOnScreen(tile, {
				width: window.innerWidth,
				height: window.innerHeight,
			});
		const duration = reduced
			? REDUCED_CLOSE_MS
			: Math.round(theaterMorphDuration(tile, to) * EXIT_SHARE);
		const options: KeyframeAnimationOptions = {
			duration,
			easing: THEATER_EXIT_EASING,
			fill: "forwards",
		};
		room.animate([{ opacity: roomOpacity }, { opacity: 0 }], options);
		const landing = screen.animate(
			canReturn
				? [pose, { ...theaterMorphPose(tile, to, drawnRadius(frame, tile)) }]
				: reduced
					? [{ opacity: 1 }, { opacity: 0 }]
					: [
							{ ...pose, opacity: 1 },
							{ ...pose, scale: "0.96", opacity: 0 },
						],
			options,
		);
		if (!picture && canReturn) {
			screen.animate(
				[
					{ opacity: screenOpacity },
					{ opacity: screenOpacity, offset: 1 - BUTTON_BLEND_SHARE },
					{ opacity: 0 },
				],
				options,
			);
		}
		// A paused tab never finishes the animation; the theater still has to close.
		const landingTimeout = new Promise<void>((resolve) => {
			window.setTimeout(resolve, CLOSE_TIMEOUT_MS);
		});
		Promise.race([landing.finished, landingTimeout])
			.then(() => {
				frame.style.opacity = "";
				dialog.close();
				frame.closest<HTMLElement>("button")?.focus({ preventScroll: true });
				onClosed();
			})
			// Unmounted mid-close: the layout effect already put the tile back.
			.catch(() => undefined);
	}, [onClosed, onClosing, request]);

	return { dialogRef, roomRef, screenRef, close };
}

function Theater({
	request,
	onClosed,
	lockScroll,
}: {
	request: TheaterRequest;
	onClosed: () => void;
	lockScroll: boolean;
}) {
	const { item, picture, stills } = request;
	const [phase, setPhase] = useState<"loading" | "playing" | "failed">(
		"loading",
	);
	const [isClosing, setIsClosing] = useState(false);
	const [poster, setPoster] = useState<TheaterPoster | null>(null);
	const posterRef = useRef<HTMLCanvasElement>(null);
	const videoRef = useRef<HTMLVideoElement>(null);
	const embedRef = useRef<HTMLIFrameElement>(null);
	const youTubeId =
		item.kind === "embed"
			? (parseTasteHeroYouTubeEmbed(item.src)?.videoId ?? null)
			: null;
	const youTubePlayer = useYouTubePlayer(
		embedRef,
		youTubeId !== null && phase === "playing",
	);
	const stageRef = useRef<HTMLDivElement>(null);
	const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
	/** Vimeo keeps its own controls: its frame doesn't answer to ours. */
	const playback = useMemo<PlaybackHandle | null>(() => {
		if (youTubePlayer) return youTubePlayback(youTubePlayer);
		if (item.kind === "embed" || phase !== "playing") return null;
		return videoRef.current ? videoPlayback(videoRef.current) : null;
	}, [item.kind, phase, youTubePlayer]);
	const softwareGpu = useSoftwareGpuRendering();
	const handleClosing = useCallback(() => {
		videoRef.current?.pause();
		setIsClosing(true);
	}, []);
	const { dialogRef, roomRef, screenRef, close } = useTheaterMotion(
		request,
		onClosed,
		handleClosing,
	);
	useLockDrawerScroll(lockScroll);
	const handleReady = useCallback(() => setPhase("playing"), []);
	const handleError = useCallback(() => setPhase("failed"), []);
	// Before paint, so the first frame of the morph already shows the tile's picture.
	useLayoutEffect(() => {
		const canvas = posterRef.current;
		if (!canvas) return;
		if (picture && drawPoster(canvas, picture)) {
			setPoster({ canvas });
			return;
		}
		let isCurrent = true;
		const tryStill = (index: number) => {
			const src = stills?.[index];
			if (!src) return;
			const image = new Image();
			image.onload = () => {
				if (isCurrent && drawPoster(canvas, image)) setPoster({ canvas });
			};
			image.onerror = () => {
				if (isCurrent) tryStill(index + 1);
			};
			image.src = src;
		};
		tryStill(0);
		return () => {
			isCurrent = false;
		};
	}, [picture, stills]);

	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;
		// A sheet behind the theater listens on the document for Escape and
		// outside presses; neither is meant for it while the theater is up.
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || document.fullscreenElement) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			close();
		};
		const keepInside = (event: Event) => event.stopPropagation();
		window.addEventListener("keydown", onKeyDown, true);
		dialog.addEventListener("pointerdown", keepInside);
		return () => {
			window.removeEventListener("keydown", onKeyDown, true);
			dialog.removeEventListener("pointerdown", keepInside);
		};
	}, [close, dialogRef]);

	return (
		<dialog
			ref={(node) => {
				dialogRef.current = node;
				setDialog(node);
			}}
			tabIndex={-1}
			aria-label={item.title}
			data-lenis-prevent
			onCancel={(event) => {
				event.preventDefault();
				close();
			}}
			className="theater pointer-events-auto fixed inset-0 m-0 size-full max-h-none max-w-none overflow-hidden bg-transparent p-0 text-pure-white outline-none backdrop:bg-transparent"
		>
			<div ref={roomRef} className="absolute inset-0">
				{/* biome-ignore lint/a11y/noStaticElementInteractions: a pointer shortcut; Escape and Close do the same. */}
				{/* biome-ignore lint/a11y/useKeyWithClickEvents: a pointer shortcut; Escape and Close do the same. */}
				<div className="theater-room absolute inset-0" onClick={close} />
				{softwareGpu ? null : (
					<div className="theater-screen-box pointer-events-none">
						<TheaterGlow
							videoRef={videoRef}
							poster={poster}
							isLive={item.kind !== "embed"}
						/>
						{youTubeId && youTubePlayer ? (
							<TheaterEmbedGlow videoId={youTubeId} main={youTubePlayer} />
						) : null}
					</div>
				)}
				<p className="theater-title pointer-events-none absolute inset-x-16 line-clamp-2 text-balance text-center font-semibold text-base text-pure-white/75 sm:text-lg">
					{item.title}
				</p>
				<button
					type="button"
					onClick={close}
					aria-label="Close"
					className="theater-close absolute top-4 right-4 inline-flex size-10 items-center justify-center rounded-full bg-pure-white/12 text-pure-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pure-white motion-reduce:transition-none [@media(hover:hover)]:hover:bg-pure-white/20"
				>
					<XmarkGlyph18 className="size-[18px]" aria-hidden />
				</button>
			</div>
			<div ref={stageRef} className="theater-stage">
				<div
					ref={screenRef}
					className="theater-screen-box overflow-hidden rounded-2xl bg-absolute-black"
				>
					<canvas
						ref={posterRef}
						width={POSTER_WIDTH}
						height={POSTER_HEIGHT}
						aria-hidden
						className="absolute inset-0 size-full"
					/>
					<div
						className={cn(
							"absolute inset-0 bg-absolute-black transition-opacity duration-200 ease-out",
							phase !== "playing" || isClosing ? "opacity-0" : "opacity-100",
						)}
					>
						{item.kind === "embed" ? (
							<iframe
								ref={embedRef}
								className="size-full border-0"
								src={
									youTubeId
										? theaterYouTubeSrc(item.src, window.location.origin)
										: item.src
								}
								title={item.title}
								allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
								allowFullScreen
								onLoad={handleReady}
							/>
						) : (
							<ScreenVideo
								item={item}
								videoRef={videoRef}
								startAt={
									picture instanceof HTMLVideoElement ? picture.currentTime : 0
								}
								onReady={handleReady}
								onError={handleError}
							/>
						)}
					</div>
					{phase === "failed" ? (
						<p
							role="alert"
							className="absolute inset-0 flex items-center justify-center bg-absolute-black/70 px-6 text-center font-medium text-pure-white text-sm"
						>
							Couldn't play this video. Close it and try again.
						</p>
					) : null}
					{playback ? (
						<TheaterControls
							handle={playback}
							root={dialog}
							stageRef={stageRef}
							videoRef={videoRef}
							isEmbed={item.kind === "embed"}
							isHidden={isClosing || phase === "failed"}
						/>
					) : null}
				</div>
			</div>
		</dialog>
	);
}

/**
 * The page goes dark and the clicked video grows from its tile into a cinema
 * screen, lit by its own colours. Escape, Close or the dark room sends it back.
 */
export function TheaterPlayer({
	request,
	onClose,
	lockScroll = true,
}: {
	request: TheaterRequest | null;
	onClose: () => void;
	/** False when a sheet underneath already holds the page still. */
	lockScroll?: boolean;
}) {
	if (!request) return null;
	return createPortal(
		<Theater request={request} onClosed={onClose} lockScroll={lockScroll} />,
		document.body,
	);
}
