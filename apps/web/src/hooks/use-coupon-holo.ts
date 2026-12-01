"use client";

import { type RefObject, useEffect, useRef } from "react";
import type { CouponHoloMotion } from "@/lib/holo/coupon-foil";
import {
	type ApplyFoilOpts,
	applyFoil,
	applyFrame,
	type Foil,
	Follow,
	fromPointer,
	Kick,
	type Live,
	Orientation,
} from "@/lib/holo/engine";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";

/** Shown in the tile when a game has no cover. */
const BLANK_TILE_SRC =
	"data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/** The original card's duotone. The cover art takes it, then flips it at an angle. */
const TILE_DARK = "#8e3a63";
const TILE_LIGHT = "#f0d3e2";

export interface UseCouponHoloArgs {
	/** Pointer target. The whole ticket, including the stub. */
	hostRef: RefObject<HTMLElement | null>;
	/** `.coupon-ticket` — receives the tilt and foil CSS variables both halves inherit. */
	faceRef: RefObject<HTMLElement | null>;
	foil: Foil;
	bodyGrad: string;
	/** Game cover for the photo tile. */
	tileSrc: string | null;
	motion: CouponHoloMotion;
	intensity: number;
}

/**
 * Foil for one store coupon, run on the Vault Holo loop (template `tilt.ts`).
 *
 * The ticket tilts toward the pointer (or the phone's tilt) and the foil sheet
 * follows a few frames late. Leaving kicks it past rest before it settles. A
 * still ticket paints one flat frame. A hover ticket only runs while the
 * pointer is on it. A drift ticket wanders on its own until it leaves the
 * screen or the tab hides. Reduced motion stays flat.
 */
export function useCouponHolo({
	hostRef,
	faceRef,
	foil,
	bodyGrad,
	tileSrc,
	motion,
	intensity,
}: UseCouponHoloArgs): void {
	const reduceMotion = usePrefersReducedMotion();
	// The tilt is a CSS transform plus a few custom properties, cheap even on a
	// software renderer, so (like the template) only reduced motion holds it flat.
	const live = motion !== "still" && !reduceMotion;
	/** Why the ticket is (or is not) moving, written to `data-holo` for debugging. */
	const holoState = live ? "live" : reduceMotion ? "reduced-motion" : "still";

	const foilRef = useRef(foil);
	foilRef.current = foil;
	const motionRef = useRef(motion);
	motionRef.current = motion;
	const intensityRef = useRef(intensity);
	intensityRef.current = intensity;

	useEffect(() => {
		const host = hostRef.current;
		const face = faceRef.current;
		if (!host || !face) return;

		const opts: ApplyFoilOpts = {
			tileSrc: tileSrc ?? BLANK_TILE_SRC,
			bodyGrad,
			tileDark: TILE_DARK,
			tileLight: TILE_LIGHT,
		};

		const paint = (
			tilt: { x: number; y: number },
			sheet: { x: number; y: number },
			time = 0,
			speed = 0,
			velocity = { x: 0, y: 0 },
		) => {
			const current = foilRef.current;
			const frameLive: Live = {
				parallax: current.parallax,
				bloom: current.bloom,
				// Cover art is a print, not a face: it takes the original full flip.
				tileFlip: "full",
			};
			applyFrame(face, tilt, sheet, current, frameLive, {
				speed,
				velocity,
				time,
			});
		};

		face.dataset.holo = holoState;
		applyFoil(face, foil, opts);
		paint({ x: 0, y: 0 }, { x: 0, y: 0 });
		if (!live) return;

		// Card catches up faster than the foil, so the sheet arrives late.
		const tilt = new Follow(0.16);
		const sheet = new Follow(0.09);
		const kick = new Kick();
		const orient = new Orientation();
		const t0 = performance.now();

		let raf = 0;
		let running = false;
		let onScreen = false;
		let hidden = document.hidden;
		let idle = 0;
		let touched = false;
		let release = 1;
		const handoff = { x: 0, y: 0 };
		let grab = 1;
		const grabFrom = { x: 0, y: 0 };
		const aim = { x: 0, y: 0 };

		const frame = () => {
			raf = 0;
			const drifting = motionRef.current === "drift";

			if (!touched) {
				release = Math.min(1, release + 0.016);
				const k = release * release;
				if (drifting) {
					// At full intensity this is the template's drift exactly
					// (0.0042 a frame, 0.28 × 0.2); smaller sales wander slower and less.
					const i = intensityRef.current;
					idle += 0.0028 + i * 0.0014;
					const ampX = 0.14 + i * 0.14;
					const driftX = Math.sin(idle) * ampX;
					const driftY = Math.cos(idle * 0.73) * ampX * (0.2 / 0.28);
					tilt.target.x = handoff.x + (driftX - handoff.x) * k;
					tilt.target.y = handoff.y + (driftY - handoff.y) * k;
				} else {
					tilt.target.x = handoff.x * (1 - k);
					tilt.target.y = handoff.y * (1 - k);
				}
			} else {
				grab = Math.min(1, grab + 0.018);
				const k = grab * grab;
				tilt.target.x = grabFrom.x + (aim.x - grabFrom.x) * k;
				tilt.target.y = grabFrom.y + (aim.y - grabFrom.y) * k;
			}

			const kickOffset = kick.step();
			if (kickOffset.x || kickOffset.y) {
				tilt.target.x += kickOffset.x;
				tilt.target.y += kickOffset.y;
			}

			tilt.step();
			sheet.target.x = tilt.value.x;
			sheet.target.y = tilt.value.y;
			sheet.step();

			paint(
				tilt.value,
				sheet.value,
				(performance.now() - t0) / 1000,
				sheet.speed,
				sheet.velocity,
			);

			const keepGoing =
				drifting ||
				release < 1 ||
				grab < 1 ||
				kick.active ||
				!tilt.settled ||
				!sheet.settled;
			if (running && keepGoing) raf = requestAnimationFrame(frame);
		};

		const wake = () => {
			if (!running || raf) return;
			raf = requestAnimationFrame(frame);
		};

		const onPointer = (event: PointerEvent) => {
			const rect = host.getBoundingClientRect();
			const next = fromPointer(rect, event.clientX, event.clientY);
			aim.x = next.x;
			aim.y = next.y;
			if (!touched) {
				touched = true;
				grabFrom.x = tilt.value.x;
				grabFrom.y = tilt.value.y;
				grab = 0;
			}
			release = 0;
			wake();
		};

		const onLeave = () => {
			touched = false;
			handoff.x = tilt.value.x;
			handoff.y = tilt.value.y;
			release = 0;
			grab = 1;
			kick.fire(tilt.velocity);
			wake();
		};

		// Phones tilt the ticket with the device, relative to how it was first held.
		const onOrient = (event: DeviceOrientationEvent) => {
			const next = orient.read(event);
			if (!next) return;
			touched = true;
			grab = 1;
			aim.x = next.x;
			aim.y = next.y;
			wake();
		};

		const sync = () => {
			const should = onScreen && !hidden;
			if (should === running) return;
			running = should;
			// The CSS sweep loops on its own; this pauses it with the rest of the ticket.
			face.dataset.onscreen = should ? "true" : "false";
			if (should) wake();
			else if (raf) {
				cancelAnimationFrame(raf);
				raf = 0;
			}
		};

		const io = new IntersectionObserver(
			(entries) => {
				onScreen = entries.some((entry) => entry.isIntersecting);
				sync();
			},
			{ threshold: 0.2 },
		);
		io.observe(host);

		const onVis = () => {
			hidden = document.hidden;
			sync();
		};
		document.addEventListener("visibilitychange", onVis);
		host.addEventListener("pointermove", onPointer);
		host.addEventListener("pointerleave", onLeave);
		window.addEventListener("deviceorientation", onOrient);

		return () => {
			running = false;
			if (raf) cancelAnimationFrame(raf);
			io.disconnect();
			document.removeEventListener("visibilitychange", onVis);
			host.removeEventListener("pointermove", onPointer);
			host.removeEventListener("pointerleave", onLeave);
			window.removeEventListener("deviceorientation", onOrient);
		};
	}, [live, holoState, foil, bodyGrad, tileSrc, hostRef, faceRef]);
}
