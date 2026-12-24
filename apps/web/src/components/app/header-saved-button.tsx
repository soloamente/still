"use client";

import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@still/ui/components/tooltip";
import IconBookmark from "@still/ui/icons/bookmark";
import IconBookmarkFilled from "@still/ui/icons/bookmark-filled";
import { cn } from "@still/ui/lib/utils";
import { motion, type Transition, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconDepthHover } from "@/components/home/icon-depth-hover";
import { type SavedFlight, subscribeSavedFlight } from "@/lib/saved-flight";
import {
	buildSavedFlightPath,
	FLIGHT_POSTER_HEIGHT,
	FLIGHT_POSTER_WIDTH,
	type SavedFlightPath,
} from "@/lib/saved-flight-path";
import "./saved-pill.css";

/** How long **Saved** stays readable once the pill has opened. */
const PILL_HOLD_MS = 1900;
/** Never hold the flight back longer than this waiting for the poster to decode. */
const DECODE_WAIT_MS = 150;
/** `px-4` either side of the label. */
const PILL_PADDING_X_PX = 32;

const POSTER_CLASS =
	"pointer-events-none fixed top-0 left-0 z-[300] rounded-2xl object-cover opacity-0";

const shortcutLinkClass = cn(
	"relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full text-foreground outline-none transition-colors duration-200 ease-out",
	"[@media(hover:hover)]:hover:bg-muted/35",
	"focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
);

/** Loads + decodes the poster so it never pops in mid-flight; gives up after a beat. */
async function decodedPoster(url: string): Promise<HTMLImageElement> {
	const img = new Image();
	img.decoding = "async";
	img.src = url;
	await Promise.race([
		img.decode().catch(() => undefined),
		new Promise((resolve) => window.setTimeout(resolve, DECODE_WAIT_MS)),
	]);
	return img;
}

/** Appends the poster to `body` and flies it; it removes itself when done. */
function launchPoster(img: HTMLImageElement, path: SavedFlightPath): Animation {
	img.alt = "";
	img.draggable = false;
	img.setAttribute("aria-hidden", "true");
	img.className = POSTER_CLASS;
	Object.assign(img.style, {
		width: `${FLIGHT_POSTER_WIDTH}px`,
		height: `${FLIGHT_POSTER_HEIGHT}px`,
		willChange: "transform, opacity",
	});
	document.body.appendChild(img);

	const animation = img.animate(path.keyframes, {
		duration: path.durationMs,
		fill: "forwards",
	});
	const remove = () => img.remove();
	animation.addEventListener("finish", remove);
	animation.addEventListener("cancel", remove);
	return animation;
}

/**
 * Header **Saved** shortcut (`/saved`). When something is saved to the library
 * (`announceSavedFlight`), the poster grows out of the tap point, flies into this button,
 * and the bookmark morphs into a **Saved** pill for a beat before settling back.
 */
export function HeaderSavedButton({
	tooltipClassName,
	iconClassName,
	pillTransition,
}: {
	tooltipClassName?: string;
	iconClassName?: string;
	/** Shared `layoutId` pill transition from the header (active-route highlight). */
	pillTransition: Transition;
}) {
	const pathname = usePathname();
	const isSavedRoute =
		pathname === "/saved" ||
		pathname.startsWith("/saved/") ||
		pathname === "/watchlist" ||
		pathname === "/quotes";
	const reduceMotion = useReducedMotion() ?? false;

	const linkRef = useRef<HTMLAnchorElement | null>(null);
	const pillRef = useRef<HTMLSpanElement | null>(null);
	const labelRef = useRef<HTMLSpanElement | null>(null);
	const liveRef = useRef<HTMLSpanElement | null>(null);
	const flightsRef = useRef(new Set<Animation>());
	const openTimersRef = useRef(new Set<number>());
	const closeTimerRef = useRef<number | undefined>(undefined);
	const mountedRef = useRef(false);
	const [portalReady, setPortalReady] = useState(false);

	useEffect(() => {
		setPortalReady(true);
	}, []);

	const openPill = useCallback(() => {
		const link = linkRef.current;
		const pill = pillRef.current;
		const label = labelRef.current;
		if (!link || !pill || !label) return;
		// Pin the pill to the button: it grows leftward over the header gap instead of
		// widening the button, so the neighbouring shortcuts never move.
		const rect = link.getBoundingClientRect();
		const width = label.offsetWidth + PILL_PADDING_X_PX;
		pill.style.top = `${rect.top}px`;
		pill.style.left = `${rect.right - width}px`;
		pill.style.width = `${width}px`;
		pill.style.height = `${rect.height}px`;
		pill.style.setProperty("--saved-pill-shift", `${width - rect.width}px`);
		// The header can be tinted by the page's artwork, and the pill lives outside it.
		pill.style.setProperty(
			"--card",
			getComputedStyle(link).getPropertyValue("--card"),
		);
		// Commit the closed position so the opening transition starts from it.
		pill.getBoundingClientRect();
		pill.dataset.open = "";
		if (liveRef.current) liveRef.current.textContent = "Saved to your library";

		// Another save landing while the pill is open only keeps it open longer.
		window.clearTimeout(closeTimerRef.current);
		closeTimerRef.current = window.setTimeout(() => {
			delete pill.dataset.open;
			if (liveRef.current) liveRef.current.textContent = "";
		}, PILL_HOLD_MS);
	}, []);

	const runFlight = useCallback(
		async (next: SavedFlight) => {
			const link = linkRef.current;
			// Header shortcuts are hidden below `md`: nothing to fly into.
			if (!link || link.getBoundingClientRect().width === 0) return;

			if (reduceMotion || !next.imageUrl) {
				openPill();
				return;
			}

			const img = await decodedPoster(next.imageUrl);
			if (!mountedRef.current) return;
			const rect = link.getBoundingClientRect();
			const path = buildSavedFlightPath(next.origin, {
				x: rect.left + rect.width / 2,
				y: rect.top + rect.height / 2,
			});
			const flight = launchPoster(img, path);
			flightsRef.current.add(flight);
			flight.addEventListener("finish", () =>
				flightsRef.current.delete(flight),
			);
			const timer = window.setTimeout(() => {
				openTimersRef.current.delete(timer);
				openPill();
			}, path.arriveMs);
			openTimersRef.current.add(timer);
		},
		[reduceMotion, openPill],
	);

	useEffect(() => {
		const flights = flightsRef.current;
		const openTimers = openTimersRef.current;
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			window.clearTimeout(closeTimerRef.current);
			for (const timer of openTimers) window.clearTimeout(timer);
			openTimers.clear();
			for (const flight of flights) flight.cancel();
			flights.clear();
		};
	}, []);

	useEffect(
		() =>
			subscribeSavedFlight((flight) => {
				void runFlight(flight);
			}),
		[runFlight],
	);

	return (
		<>
			<Tooltip>
				<TooltipTrigger
					render={
						<Link
							ref={linkRef}
							href="/saved"
							className={shortcutLinkClass}
							aria-label="Your saved titles, lists, and quotes"
							aria-current={isSavedRoute ? "page" : undefined}
						>
							{isSavedRoute ? (
								<motion.span
									layoutId="home-sticky-shortcut-pill"
									className="absolute inset-0 z-0 rounded-full bg-card"
									transition={pillTransition}
								/>
							) : null}
							<span className="relative z-10 flex items-center justify-center">
								<IconDepthHover motion="flip">
									{isSavedRoute ? (
										<IconBookmarkFilled className={iconClassName} />
									) : (
										<IconBookmark className={iconClassName} />
									)}
								</IconDepthHover>
							</span>
						</Link>
					}
				/>
				<TooltipContent sideOffset={2} className={tooltipClassName}>
					Saved
				</TooltipContent>
			</Tooltip>
			{portalReady
				? createPortal(
						// Sits exactly over the button and stays invisible until a save lands.
						<span
							ref={pillRef}
							aria-hidden
							className="saved-pill pointer-events-none fixed top-0 left-0 z-[290] overflow-hidden rounded-full text-foreground"
						>
							<span className="saved-pill-track absolute inset-0 rounded-full bg-card" />
							<span className="saved-pill-icon absolute inset-y-0 right-0 flex w-11 items-center justify-center">
								{isSavedRoute ? (
									<IconBookmarkFilled className={iconClassName} />
								) : (
									<IconBookmark className={iconClassName} />
								)}
							</span>
							<span className="absolute inset-0 flex items-center justify-center">
								<span
									ref={labelRef}
									className="saved-pill-label whitespace-nowrap font-medium text-sm"
								>
									Saved
								</span>
							</span>
						</span>,
						document.body,
					)
				: null}
			<span ref={liveRef} className="sr-only" aria-live="polite" />
		</>
	);
}
