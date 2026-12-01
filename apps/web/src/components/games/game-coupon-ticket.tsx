"use client";

import { cn } from "@still/ui/lib/utils";
import { Check, Copy } from "lucide-react";
import { animate } from "motion/react";
import {
	type CSSProperties,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";

import { useCouponHolo } from "@/hooks/use-coupon-holo";
import { couponHoloForSavings } from "@/lib/holo/coupon-foil";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";

const STUB_WIDTH = "3.25rem";
const NOTCH = "5px";

/** Semicircle bites on the body's right edge — the stub's left edge completes the holes. */
const BODY_MASK = [
	`radial-gradient(circle ${NOTCH} at 100% 0, #0000 98%, #000) top / 100% 51% no-repeat`,
	`radial-gradient(circle ${NOTCH} at 100% 100%, #0000 98%, #000) bottom / 100% 51% no-repeat`,
].join(", ");

const STUB_MASK = [
	`radial-gradient(circle ${NOTCH} at 0 0, #0000 98%, #000) top / 100% 51% no-repeat`,
	`radial-gradient(circle ${NOTCH} at 0 100%, #0000 98%, #000) bottom / 100% 51% no-repeat`,
].join(", ");

/** The stub at rest on the ticket. */
const STUB_ATTACHED = { x: 0, y: 0, rotate: 0, opacity: 1 };

/**
 * The template's 1100px perspective is tuned for a card about 400px wide.
 * Keeping the same ratio to the ticket's width gives the coupon the same depth
 * at its own size; a fixed 1100px leaves a 180px ticket looking flat.
 */
const PERSPECTIVE_PER_WIDTH = 1100 / 400;

function ticketPerspective(width: number | null): number {
	return Math.round((width ?? 180) * PERSPECTIVE_PER_WIDTH);
}

/** The Vault card's resting shadow, as a drop shadow so it follows the notches and the torn stub. */
const TICKET_SHADOW =
	"drop-shadow(0 1px 1px rgba(16, 22, 40, 0.14)) drop-shadow(0 8px 10px rgba(16, 22, 40, 0.3))";

/**
 * A stable offset into the sweep cycle per code, so a column of coupons
 * catches the light one after another instead of all at once.
 */
function sweepDelaySeconds(code: string, periodSeconds: number): number {
	let hash = 0;
	for (const char of code) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	return -((hash % 1000) / 1000) * periodSeconds;
}

/**
 * Coupon ticket, sized to its code. The foil follows the discount (still,
 * hover, or drifting) on the full Vault Holo stack, with the game's cover in
 * the photo tile and a holographic sweep that comes round more often on bigger
 * cuts. Copying rips the stub off along the perforation; it snaps back once
 * another coupon is copied.
 */
export function GameCouponTicket({
	code,
	savingsPercent,
	coverUrl,
	copied,
	onCopy,
}: {
	code: string;
	savingsPercent: number | null;
	/** Game cover for the photo tile. No cover, no tile. */
	coverUrl: string | null;
	copied: boolean;
	onCopy: () => void;
}) {
	const reduceMotion = usePrefersReducedMotion();
	const look = useMemo(
		() => couponHoloForSavings(savingsPercent),
		[savingsPercent],
	);
	const hostRef = useRef<HTMLButtonElement>(null);
	/** Tilting `.coupon-ticket` — the engine's frame vars land here. */
	const ticketRef = useRef<HTMLSpanElement>(null);
	/** Body half — recoils when the stub tears away. */
	const faceRef = useRef<HTMLSpanElement>(null);
	const stubRef = useRef<HTMLSpanElement>(null);
	/** Whether the stub is currently off — the first render never animates it back. */
	const tornRef = useRef(false);
	const [ticketWidth, setTicketWidth] = useState<number | null>(null);

	useCouponHolo({
		hostRef,
		faceRef: ticketRef,
		foil: look.foil,
		bodyGrad: look.bodyGrad,
		tileSrc: coverUrl,
		motion: look.motion,
		intensity: look.intensity,
	});

	// The print is one gradient split across body and stub, so it needs the
	// real ticket width to line up at the perforation.
	useLayoutEffect(() => {
		const host = hostRef.current;
		if (!host) return;
		const measure = () => setTicketWidth(host.offsetWidth);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(host);
		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		const stub = stubRef.current;
		const face = faceRef.current;
		if (!stub || !face) return;

		if (!copied) {
			// Another coupon was copied: the stub comes back. Nothing to do on mount.
			if (!tornRef.current) return;
			tornRef.current = false;
			if (reduceMotion) {
				Object.assign(stub.style, { transform: "none", opacity: "1" });
				return;
			}
			const mend = animate(stub, STUB_ATTACHED, {
				type: "spring",
				visualDuration: 0.38,
				bounce: 0.22,
			});
			return () => mend.stop();
		}

		// Re-copying a ticket that is already torn keeps it torn.
		if (tornRef.current) return;
		tornRef.current = true;
		if (reduceMotion) {
			stub.style.opacity = "0";
			return;
		}
		// The stub tugs against the perforation, then the paper gives and it falls away.
		const stubRip = animate(
			stub,
			{
				x: [0, -6, 14],
				y: [0, 0, 32],
				rotate: [0, -8, 18],
				opacity: [1, 1, 0],
			},
			{
				duration: 0.52,
				times: [0, 0.2, 1],
				ease: ["easeOut", [0.16, 0.84, 0.28, 1]],
			},
		);
		const recoil = animate(
			face,
			{ x: [0, 2.5, 0], rotate: [0, 0.7, 0] },
			{ duration: 0.52, times: [0, 0.22, 1], ease: "easeOut" },
		);
		return () => {
			stubRip.stop();
			recoil.stop();
		};
	}, [copied, reduceMotion]);

	const showPercent = savingsPercent != null && savingsPercent > 0;

	return (
		<button
			ref={hostRef}
			type="button"
			onClick={onCopy}
			style={
				{
					"--ticket-w": ticketWidth ? `${ticketWidth}px` : "100%",
					"--body-grad": look.bodyGrad,
					...(look.sweepSeconds != null && {
						"--sweep-period": `${look.sweepSeconds}s`,
						"--sweep-delay": `${sweepDelaySeconds(code, look.sweepSeconds)}s`,
					}),
					perspective: `${ticketPerspective(ticketWidth)}px`,
					filter: TICKET_SHADOW,
				} as CSSProperties
			}
			className="inline-flex h-11 shrink-0 cursor-pointer select-none rounded-xl outline-none focus-visible:shadow-[0_0_0_2px_var(--color-foreground)]"
		>
			<span ref={ticketRef} className="coupon-ticket">
				<span
					ref={faceRef}
					className="coupon-ticket__face coupon-ticket__face--body min-w-0"
					style={{ mask: BODY_MASK, WebkitMask: BODY_MASK }}
				>
					<CouponFoilSheet sweep={look.sweepSeconds != null} />
					<span
						className={cn(
							"coupon-ticket__content min-w-0 gap-2 pr-5 text-left",
							coverUrl ? "pl-2.5" : "pl-3.5",
						)}
					>
						{coverUrl ? <CouponPhotoTile /> : null}
						<span className="flex min-w-0 flex-col justify-center">
							{/* The row already names the store, so the label says what a click does. Both labels share one cell, so the ticket never changes width. */}
							<span className="grid font-medium text-[10px] leading-none opacity-70">
								<span
									className={cn(
										"col-start-1 row-start-1",
										copied && "invisible",
									)}
								>
									Click to copy
								</span>
								<span
									className={cn(
										"col-start-1 row-start-1",
										!copied && "invisible",
									)}
								>
									Copied
								</span>
							</span>
							<span className="flex min-w-0 items-center gap-1 font-semibold text-sm uppercase leading-tight tracking-tight">
								<span className="max-w-28 truncate">{code}</span>
								{copied ? (
									<Check
										aria-hidden
										className="size-3 shrink-0"
										strokeWidth={3}
									/>
								) : (
									<Copy
										aria-hidden
										className="size-3 shrink-0 opacity-60"
										strokeWidth={2.5}
									/>
								)}
							</span>
						</span>
					</span>
					{/* Torn fibers — they appear as the perforation gives. */}
					<svg
						aria-hidden="true"
						viewBox="0 0 10 44"
						preserveAspectRatio="none"
						className={cn(
							"pointer-events-none absolute inset-y-0 right-0 z-[3] h-full w-2.5 transition-opacity duration-150",
							copied ? "opacity-100 delay-100" : "opacity-0",
						)}
					>
						<path
							fill="rgba(255,255,255,0.92)"
							d="M10 0 L3.5 2.4 L8.2 5.2 L2.4 8.8 L7.4 12.2 L2 16.4 L8 20 L3 23.6 L8.6 27.2 L1.8 31.2 L7 34.6 L2.6 38 L7.6 41.4 L10 44 Z"
						/>
					</svg>
				</span>
				<span
					ref={stubRef}
					aria-hidden={copied}
					className="coupon-ticket__face coupon-ticket__face--stub shrink-0 border-neutral-900/25 border-l border-dashed"
					style={{ width: STUB_WIDTH, mask: STUB_MASK, WebkitMask: STUB_MASK }}
				>
					<CouponFoilSheet sweep={look.sweepSeconds != null} />
					<span className="coupon-ticket__content w-full justify-center font-semibold text-sm tabular-nums">
						{showPercent ? `${savingsPercent}%` : "···"}
					</span>
				</span>
			</span>
		</button>
	);
}

/**
 * The Vault Holo stack for one half of the ticket, in the template's order,
 * plus the periodic sweep on top. The sheet is ticket-wide in both halves, so
 * print, foil and sweep run on unbroken across the perforation.
 */
function CouponFoilSheet({ sweep }: { sweep: boolean }) {
	return (
		<>
			<span className="coupon-ticket__sheet" aria-hidden="true">
				<span className="holo-body" />
				<span className="coupon-ticket__pattern" />
				<span className="coupon-ticket__pattern--lit" />
				<span className="holo-foil" />
				<span className="holo-foil--b" />
				<span className="holo-foil--c" />
				<span className="holo-smear" />
				<span className="holo-spot" />
				<span className="holo-noise" />
				<span className="holo-glare" />
				{sweep ? <span className="coupon-ticket__sweep" /> : null}
			</span>
			<span className="holo-sheen" aria-hidden="true" />
		</>
	);
}

/** The template's photo tile, every layer in order. The cover comes in through `--tile-src`. */
function CouponPhotoTile() {
	return (
		<span className="coupon-tile" aria-hidden="true">
			<span className="coupon-tile__photo" />
			<span className="coupon-tile__photo--neg" />
			<span className="coupon-tile__duo" />
			<span className="coupon-tile__tone" />
			<span className="coupon-tile__foil" />
			<span className="coupon-tile__grain" />
			<span className="coupon-tile__wear" />
			<span className="coupon-tile__vignette" />
			<span className="coupon-tile__gloss" />
		</span>
	);
}
