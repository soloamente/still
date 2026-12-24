"use client";

import { cn } from "@still/ui/lib/utils";
import { ChevronLeft, ChevronRight, Download, Loader2, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";

import type { MovieDetailHeroSlide } from "@/components/movie/movie-detail-hero-media";
import {
	downloadTmdbImage,
	tmdbImageDownloadFilename,
} from "@/lib/download-tmdb-image";
import { isIgdbCdnUrl, isSteamCdnUrl } from "@/lib/igdb-image-url";
import {
	isTmdbCdnUrl,
	tmdbCorsSrc,
	tmdbCrossOrigin,
} from "@/lib/tmdb-poster-url";

/** Open / close morph — same feel as the diary poster growing into its dialog. */
const MORPH_MS = 420;
const MORPH_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
/** Backdrop and controls fade. */
const CHROME_FADE_MS = 220;

function findTile(id: string): HTMLElement | null {
	return document.querySelector<HTMLElement>(
		`[data-detail-image="${CSS.escape(id)}"]`,
	);
}

/** Transform that places `to`'s box over `from`'s box (origin top-left). */
function flipTransform(from: DOMRect, to: DOMRect): string {
	const dx = from.left - to.left;
	const dy = from.top - to.top;
	const sx = from.width / Math.max(1, to.width);
	const sy = from.height / Math.max(1, to.height);
	return `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
}

function isOnScreen(rect: DOMRect): boolean {
	return (
		rect.width > 0 &&
		rect.bottom > 0 &&
		rect.right > 0 &&
		rect.top < window.innerHeight &&
		rect.left < window.innerWidth
	);
}

/** Fallback frame when a slide carries no TMDb aspect ratio (landscape stills). */
const DEFAULT_ASPECT_RATIO = 16 / 9;

/** Tag on a rail tile (`data-detail-image`) so the viewer can grow out of it and back. */
export function detailImageLayoutId(scope: string, key: string): string {
	return `detail-image:${scope}:${key}`;
}

const LIGHTBOX_CONTROL_CLASS =
	"inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white/12 px-4 font-medium text-sm text-white transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 disabled:opacity-60 [@media(hover:hover)]:hover:bg-white/22";

/**
 * Full-screen image viewer for detail stills and posters: dimmed backdrop, the
 * tapped tile grows into place (shared layout), arrows / ←→ step, Esc or a tap
 * on the backdrop closes, and Download saves the full-resolution file.
 * `index === null` means closed.
 */
export function DetailImageLightbox({
	slides,
	index,
	onIndexChange,
	onClose,
	layoutScope,
	titleSlug,
	defaultAspectRatio = DEFAULT_ASPECT_RATIO,
	showDownload = true,
	kindLabel = "Image",
}: {
	slides: MovieDetailHeroSlide[];
	index: number | null;
	onIndexChange: (index: number) => void;
	onClose: () => void;
	layoutScope: string;
	titleSlug: string;
	defaultAspectRatio?: number;
	showDownload?: boolean;
	/** Screen-reader noun, e.g. “Still” or “Poster”. */
	kindLabel?: string;
}) {
	const [mounted, setMounted] = useState(false);
	useEffect(() => setMounted(true), []);

	if (!mounted) return null;

	return createPortal(
		<AnimatePresence>
			{index != null && slides[index] ? (
				<LightboxDialog
					key="detail-image-lightbox"
					slides={slides}
					index={index}
					onIndexChange={onIndexChange}
					onClose={onClose}
					layoutScope={layoutScope}
					titleSlug={titleSlug}
					defaultAspectRatio={defaultAspectRatio}
					showDownload={showDownload}
					kindLabel={kindLabel}
				/>
			) : null}
		</AnimatePresence>,
		document.body,
	);
}

function LightboxDialog({
	slides,
	index,
	onIndexChange,
	onClose,
	layoutScope,
	titleSlug,
	defaultAspectRatio,
	showDownload,
	kindLabel,
}: {
	slides: MovieDetailHeroSlide[];
	index: number;
	onIndexChange: (index: number) => void;
	onClose: () => void;
	layoutScope: string;
	titleSlug: string;
	defaultAspectRatio: number;
	showDownload: boolean;
	kindLabel: string;
}) {
	const reduceMotion = useReducedMotion();
	const closeRef = useRef<HTMLButtonElement>(null);
	const figureRef = useRef<HTMLElement>(null);
	const rootRef = useRef<HTMLDivElement>(null);
	const closingRef = useRef(false);
	const openedKeyRef = useRef<string | null>(null);
	const [downloading, setDownloading] = useState(false);
	const slide = slides[index];
	const total = slides.length;
	const canStep = total > 1;

	const tileId = slide ? detailImageLayoutId(layoutScope, slide.key) : null;

	// Grow out of the clicked tile (first open only — stepping just swaps).
	useLayoutEffect(() => {
		const figure = figureRef.current;
		if (!figure || !tileId || openedKeyRef.current != null) return;
		openedKeyRef.current = tileId;
		const tile = findTile(tileId);
		if (!tile || reduceMotion) return;
		const from = tile.getBoundingClientRect();
		if (!isOnScreen(from)) return;
		tile.style.visibility = "hidden";
		figure.style.transformOrigin = "top left";
		figure.animate(
			[
				{ transform: flipTransform(from, figure.getBoundingClientRect()) },
				{ transform: "none" },
			],
			{ duration: MORPH_MS, easing: MORPH_EASE },
		);
	}, [tileId, reduceMotion]);

	/** Shrink back into the tile, then let the dialog unmount. */
	const requestClose = useCallback(() => {
		if (closingRef.current) return;
		closingRef.current = true;
		const figure = figureRef.current;
		const tile = tileId ? findTile(tileId) : null;
		const showAllTiles = () => {
			for (const el of document.querySelectorAll<HTMLElement>(
				"[data-detail-image]",
			)) {
				el.style.visibility = "";
			}
		};
		let finished = false;
		const finish = () => {
			if (finished) return;
			finished = true;
			showAllTiles();
			onClose();
		};
		// The close fade is driven here, not by a Motion `exit`: an exit fade
		// would restart the backdrop at full opacity after this one had already
		// faded it, flashing black while the image settles into its tile.
		const fadeOut = (targets: Iterable<Element>, duration: number) => {
			for (const el of targets) {
				el.animate([{ opacity: 1 }, { opacity: 0 }], {
					duration,
					easing: "ease-out",
					fill: "forwards",
				});
			}
		};
		const to = tile?.getBoundingClientRect();
		if (!figure || !to || reduceMotion || !isOnScreen(to)) {
			const root = rootRef.current;
			if (!root || reduceMotion) {
				finish();
				return;
			}
			fadeOut([root], CHROME_FADE_MS);
			window.setTimeout(finish, CHROME_FADE_MS);
			return;
		}
		tile?.style.setProperty("visibility", "hidden");
		fadeOut(
			rootRef.current?.querySelectorAll("[data-lightbox-chrome]") ?? [],
			MORPH_MS * 0.8,
		);
		figure.style.transformOrigin = "top left";
		const animation = figure.animate(
			[
				{ transform: "none" },
				{ transform: flipTransform(to, figure.getBoundingClientRect()) },
			],
			{ duration: MORPH_MS * 0.85, easing: MORPH_EASE, fill: "forwards" },
		);
		animation.onfinish = finish;
		// Background tabs pause animations — never leave the viewer stuck open.
		window.setTimeout(finish, MORPH_MS + 200);
	}, [tileId, reduceMotion, onClose]);

	// Never leave a tile hidden if the dialog unmounts some other way.
	useEffect(
		() => () => {
			for (const el of document.querySelectorAll<HTMLElement>(
				"[data-detail-image]",
			)) {
				el.style.visibility = "";
			}
		},
		[],
	);

	const step = useCallback(
		(delta: number) => {
			if (!canStep) return;
			onIndexChange((index + delta + total) % total);
		},
		[canStep, index, onIndexChange, total],
	);

	// Lock page scroll and restore focus to whatever opened the viewer.
	useEffect(() => {
		const opener = document.activeElement as HTMLElement | null;
		const root = document.documentElement;
		const previousOverflow = root.style.overflow;
		root.style.overflow = "hidden";
		closeRef.current?.focus();
		return () => {
			root.style.overflow = previousOverflow;
			opener?.focus?.();
		};
	}, []);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				event.preventDefault();
				requestClose();
			} else if (event.key === "ArrowRight") {
				event.preventDefault();
				step(1);
			} else if (event.key === "ArrowLeft") {
				event.preventDefault();
				step(-1);
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [requestClose, step]);

	async function handleDownload() {
		if (!slide || downloading) return;
		setDownloading(true);
		try {
			await downloadTmdbImage(
				slide.srcFull ?? slide.src,
				tmdbImageDownloadFilename(titleSlug, index + 1),
			);
		} finally {
			setDownloading(false);
		}
	}

	if (!slide) return null;

	const aspectRatio =
		typeof slide.aspectRatio === "number" &&
		Number.isFinite(slide.aspectRatio) &&
		slide.aspectRatio > 0
			? slide.aspectRatio
			: defaultAspectRatio;
	const fullSrc = slide.srcFull ?? slide.src;
	// Backdrop and controls fade in; the image itself never fades, so it visibly
	// grows out of (and back into) its card in the rail. No `exit`: closing
	// fades them in `requestClose`, then the dialog unmounts at once.
	const chromeFade = {
		"data-lightbox-chrome": "",
		initial: { opacity: 0 },
		animate: { opacity: 1 },
		transition: {
			duration: reduceMotion ? 0 : CHROME_FADE_MS / 1000,
			ease: "easeOut" as const,
		},
	};

	return (
		<motion.div
			ref={rootRef}
			role="dialog"
			aria-modal="true"
			aria-label={`${kindLabel} ${index + 1} of ${total}: ${slide.label}`}
			data-lenis-prevent
			className="fixed inset-0 z-[250] flex flex-col overscroll-contain"
		>
			{/* Dimmed backdrop — tap anywhere outside the image to close. */}
			<motion.button
				type="button"
				aria-label="Close"
				tabIndex={-1}
				className="absolute inset-0 cursor-zoom-out bg-absolute-black/95"
				onClick={requestClose}
				{...chromeFade}
			/>

			<motion.div
				className="relative z-10 flex items-center justify-between gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6"
				{...chromeFade}
			>
				<p className="min-w-0 truncate text-sm text-white/80 tabular-nums">
					<span className="font-semibold text-white">
						{index + 1} / {total}
					</span>
					<span className="ml-3 hidden sm:inline">{slide.label}</span>
				</p>
				<div className="flex shrink-0 items-center gap-2">
					{showDownload ? (
						<button
							type="button"
							className={LIGHTBOX_CONTROL_CLASS}
							onClick={() => void handleDownload()}
							disabled={downloading}
							aria-label="Download full resolution"
						>
							{downloading ? (
								<Loader2 className="size-4 animate-spin" aria-hidden />
							) : (
								<Download className="size-4" aria-hidden />
							)}
							<span className="hidden sm:inline">Full resolution</span>
						</button>
					) : null}
					<button
						ref={closeRef}
						type="button"
						className={cn(LIGHTBOX_CONTROL_CLASS, "w-11 px-0")}
						onClick={requestClose}
						aria-label="Close viewer"
					>
						<X className="size-5" aria-hidden />
					</button>
				</div>
			</motion.div>

			<div className="pointer-events-none relative z-10 flex min-h-0 flex-1 items-center justify-center px-4 py-4 sm:px-20">
				<motion.figure
					key={slide.key}
					ref={figureRef}
					className="pointer-events-auto relative overflow-hidden rounded-2xl bg-absolute-black sm:rounded-3xl"
					style={{
						aspectRatio: String(aspectRatio),
						width: `min(100%, calc((100svh - 9rem) * ${aspectRatio}))`,
					}}
				>
					<Image
						src={tmdbCorsSrc(fullSrc)}
						alt={slide.label}
						fill
						priority
						sizes="92vw"
						className="object-contain"
						draggable={false}
						unoptimized={
							isTmdbCdnUrl(fullSrc) ||
							isIgdbCdnUrl(fullSrc) ||
							isSteamCdnUrl(fullSrc)
						}
						crossOrigin={tmdbCrossOrigin(fullSrc)}
					/>
				</motion.figure>
			</div>

			{canStep ? (
				<>
					<motion.button
						type="button"
						{...chromeFade}
						className={cn(
							LIGHTBOX_CONTROL_CLASS,
							"absolute top-1/2 left-3 z-10 w-11 -translate-y-1/2 px-0 sm:left-6 sm:size-12",
						)}
						onClick={() => step(-1)}
						aria-label={`Previous ${kindLabel.toLowerCase()}`}
					>
						<ChevronLeft className="size-5" aria-hidden />
					</motion.button>
					<motion.button
						type="button"
						{...chromeFade}
						className={cn(
							LIGHTBOX_CONTROL_CLASS,
							"absolute top-1/2 right-3 z-10 w-11 -translate-y-1/2 px-0 sm:right-6 sm:size-12",
						)}
						onClick={() => step(1)}
						aria-label={`Next ${kindLabel.toLowerCase()}`}
					>
						<ChevronRight className="size-5" aria-hidden />
					</motion.button>
				</>
			) : null}

			<motion.p
				className="relative z-10 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-white/60 text-xs"
				{...chromeFade}
			>
				<span className="hidden sm:inline">← → to browse · Esc to close</span>
			</motion.p>
		</motion.div>
	);
}
