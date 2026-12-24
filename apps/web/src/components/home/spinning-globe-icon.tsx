"use client";

// A globe icon that spins in 3D. Meridians and the equator are real 3D circles
// on a unit sphere: each frame they are rotated (spin about the axis, tilt
// toward the viewer, lean in the screen plane), projected into SVG paths and
// split into the half facing the viewer and the half behind it. The outline is
// a plain circle because a sphere always projects to one.
//
// The rest pose is rendered on the server; the animation loop only runs while
// something moves (a hover spin, continuous spin or follow mode), and stays
// still under prefers-reduced-motion.

import { useReducedMotion } from "motion/react";
import { type RefObject, useEffect, useRef } from "react";

export type GlobeMotion = "hover" | "continuous" | "follow";

export type GlobeSettings = {
	meridians: number;
	/** Degrees between neighbouring meridians; 0 spreads them evenly over 180°. */
	meridianSpacing: number;
	parallels: number;
	equator: boolean;
	/** Degrees the axis tips toward the viewer. */
	tilt: number;
	/** Degrees the axis leans in the screen plane. */
	lean: number;
	/** Longitude of the first meridian at rest. */
	restPhase: number;
	/** Opacity of lines on the far side of the globe (1 = drawn like the front). */
	backOpacity: number;
	/** Bold Nucleo-weight lines (lineWidth) instead of the thin outline stroke. */
	solid: boolean;
	/** Line width in solid style, in 24-unit icon space. */
	lineWidth: number;
	motion: GlobeMotion;
	/** Degrees per hover spin. */
	hoverTurn: number;
	hoverSeconds: number;
	/** Degrees per second in continuous mode. */
	speed: number;
	/** Max degrees of yaw/pitch in follow mode. */
	followRange: number;
};

/**
 * Nucleo stroke weight and size; three evenly spaced meridians with the far side
 * hidden, so there are always meridian arcs inside the rim while it spins.
 */
export const DEFAULT_GLOBE_SETTINGS: GlobeSettings = {
	meridians: 3,
	meridianSpacing: 0,
	parallels: 0,
	equator: true,
	tilt: 0,
	lean: 0,
	restPhase: 30,
	backOpacity: 0,
	solid: true,
	lineWidth: 2,
	motion: "hover",
	hoverTurn: 180,
	hoverSeconds: 0.9,
	speed: 40,
	followRange: 35,
};

type Props = {
	/** Rendered width and height in px; a className size (e.g. size-5) overrides it. */
	size?: number;
	/** Stroke width for the outline style. */
	strokeWidth?: number;
	/** Live settings (e.g. from a tuning panel); defaults to DEFAULT_GLOBE_SETTINGS. */
	settingsRef?: RefObject<GlobeSettings>;
	pointerRef?: RefObject<{ x: number; y: number }>;
	className?: string;
};

const DEG = Math.PI / 180;
const CENTER = 12;
/** Nucleo draws the rim at radius 7.25 of 18; the same proportion in a 24-unit box. */
const RADIUS = (7.25 * 24) / 18;
const SAMPLES = 64;
/** Follow mode stops animating once yaw and pitch are this close to their target. */
const SETTLE_DEGREES = 0.05;

type Rotation = { spin: number; tilt: number; lean: number };
type Vec3 = readonly [number, number, number];
type Halves = { front: string; back: string };

/** Rotate a point on the unit sphere: spin about y, tilt about x, lean about z. */
function rotate([x0, y0, z0]: Vec3, r: Rotation): Vec3 {
	const x1 = x0 * Math.cos(r.spin) + z0 * Math.sin(r.spin);
	const z1 = -x0 * Math.sin(r.spin) + z0 * Math.cos(r.spin);
	const y2 = y0 * Math.cos(r.tilt) - z1 * Math.sin(r.tilt);
	const z2 = y0 * Math.sin(r.tilt) + z1 * Math.cos(r.tilt);
	return [
		x1 * Math.cos(r.lean) - y2 * Math.sin(r.lean),
		x1 * Math.sin(r.lean) + y2 * Math.cos(r.lean),
		z2,
	];
}

/** Project a 3D circle and split it into the part facing the viewer and the part behind. */
function circleHalves(pointAt: (t: number) => Vec3, r: Rotation): Halves {
	let front = "";
	let back = "";
	let previous: boolean | null = null;
	let lastPoint = "";
	for (let i = 0; i <= SAMPLES; i++) {
		const [x, y, z] = rotate(pointAt((i / SAMPLES) * Math.PI * 2), r);
		const point = `${(CENTER + x * RADIUS).toFixed(2)} ${(CENTER - y * RADIUS).toFixed(2)}`;
		const facing = z >= 0;
		if (facing !== previous) {
			// Start the new run at the previous point so the halves meet without a gap.
			const start = `M${lastPoint || point}`;
			if (facing) front += start;
			else back += start;
		}
		if (facing) front += `L${point}`;
		else back += `L${point}`;
		previous = facing;
		lastPoint = point;
	}
	return { front, back };
}

function globePaths(s: GlobeSettings, r: Rotation): Halves {
	const circles: ((t: number) => Vec3)[] = [];
	const meridians = Math.max(0, Math.round(s.meridians));
	for (let k = 0; k < meridians; k++) {
		const spacing =
			s.meridianSpacing > 0 ? s.meridianSpacing * DEG : Math.PI / meridians;
		const lon = k * spacing;
		// A full great circle through both poles covers longitudes lon and lon + 180°.
		circles.push((t) => [
			Math.cos(t) * Math.sin(lon),
			Math.sin(t),
			Math.cos(t) * Math.cos(lon),
		]);
	}
	const latitudes = s.equator ? [0] : [];
	const parallels = Math.max(0, Math.round(s.parallels));
	for (let j = 1; j <= parallels; j++) {
		const lat = (j * 90) / (parallels + 1);
		latitudes.push(lat, -lat);
	}
	for (const latDeg of latitudes) {
		const lat = latDeg * DEG;
		circles.push((t) => [
			Math.cos(lat) * Math.sin(t),
			Math.sin(lat),
			Math.cos(lat) * Math.cos(t),
		]);
	}
	return circles.reduce<Halves>(
		(acc, pointAt) => {
			const h = circleHalves(pointAt, r);
			return { front: acc.front + h.front, back: acc.back + h.back };
		},
		{ front: "", back: "" },
	);
}

const restRotation = (s: GlobeSettings): Rotation => ({
	spin: s.restPhase * DEG,
	tilt: s.tilt * DEG,
	lean: s.lean * DEG,
});

const easeInOut = (t: number) =>
	(1 - Math.cos(Math.PI * Math.min(1, Math.max(0, t)))) / 2;

export function SpinningGlobeIcon({
	size = 24,
	strokeWidth = 1.75,
	settingsRef,
	pointerRef,
	className,
}: Props) {
	const fallbackRef = useRef(DEFAULT_GLOBE_SETTINGS);
	const liveRef = settingsRef ?? fallbackRef;
	const reducedMotion = useReducedMotion() ?? false;
	const svgRef = useRef<SVGSVGElement>(null);
	const frontRef = useRef<SVGPathElement>(null);
	const backRef = useRef<SVGPathElement>(null);
	const outlineRef = useRef<SVGGElement>(null);
	const hoverRef = useRef<{ start: number; from: number } | null>(null);
	const spinRef = useRef(0);
	const wakeRef = useRef<() => void>(() => undefined);

	useEffect(() => {
		let frame = 0;
		let last = 0;
		let yaw = 0;
		let pitch = 0;

		const draw = (s: GlobeSettings) => {
			const { front, back } = globePaths(s, {
				spin: (s.restPhase + spinRef.current + yaw) * DEG,
				tilt: (s.tilt + pitch) * DEG,
				lean: s.lean * DEG,
			});
			frontRef.current?.setAttribute("d", front);
			backRef.current?.setAttribute("d", back);
			backRef.current?.setAttribute("stroke-opacity", String(s.backOpacity));
			outlineRef.current?.setAttribute(
				"stroke-width",
				String(s.solid ? s.lineWidth : strokeWidth),
			);
		};

		const tick = (now: number) => {
			frame = 0;
			const s = liveRef.current;
			const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
			last = now;
			const animate = !reducedMotion;

			if (animate && s.motion === "continuous")
				spinRef.current = (spinRef.current + s.speed * dt) % 360;
			const hover = hoverRef.current;
			if (hover) {
				const t = (now - hover.start) / 1000 / Math.max(0.05, s.hoverSeconds);
				spinRef.current = hover.from + s.hoverTurn * easeInOut(t);
				if (t >= 1) {
					hoverRef.current = null;
					spinRef.current %= 360;
				}
			}

			// Follow mode: turn toward the pointer with exponential smoothing.
			let tx = 0;
			let ty = 0;
			const pointer = pointerRef?.current;
			const rect = svgRef.current?.getBoundingClientRect();
			if (animate && s.motion === "follow" && pointer && rect) {
				const reach = Math.max(rect.width * 8, 160);
				tx = Math.max(
					-1,
					Math.min(1, (pointer.x - (rect.left + rect.width / 2)) / reach),
				);
				ty = Math.max(
					-1,
					Math.min(1, (pointer.y - (rect.top + rect.height / 2)) / reach),
				);
			}
			const k = 1 - 0.86 ** (dt * 60);
			yaw += (tx * s.followRange - yaw) * k;
			pitch += (ty * s.followRange - pitch) * k;

			draw(s);

			const settling =
				Math.abs(yaw - tx * s.followRange) > SETTLE_DEGREES ||
				Math.abs(pitch - ty * s.followRange) > SETTLE_DEGREES;
			const moving =
				hoverRef.current !== null ||
				(animate && (s.motion === "continuous" || s.motion === "follow")) ||
				settling;
			if (moving) frame = requestAnimationFrame(tick);
			else last = 0;
		};

		wakeRef.current = () => {
			if (!frame) frame = requestAnimationFrame(tick);
		};
		wakeRef.current();

		// Spin when the pointer enters the icon's button or link, not just the glyph.
		const svg = svgRef.current;
		const host = svg?.closest("button, a") ?? svg;
		const onEnter = () => {
			const s = liveRef.current;
			if (reducedMotion || s.motion !== "hover" || hoverRef.current) return;
			hoverRef.current = {
				start: performance.now(),
				from: spinRef.current % 360,
			};
			wakeRef.current();
		};
		host?.addEventListener("pointerenter", onEnter);
		return () => {
			host?.removeEventListener("pointerenter", onEnter);
			cancelAnimationFrame(frame);
			wakeRef.current = () => undefined;
		};
	}, [liveRef, pointerRef, strokeWidth, reducedMotion]);

	// Settings may change between renders (tuning panels): redraw once.
	useEffect(() => {
		wakeRef.current();
	});

	const rest = liveRef.current;
	const initial = globePaths(rest, restRotation(rest));

	return (
		<svg
			ref={svgRef}
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={strokeWidth}
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden
			role="presentation"
			className={className}
		>
			<g
				ref={outlineRef}
				strokeWidth={rest.solid ? rest.lineWidth : strokeWidth}
			>
				<path ref={backRef} d={initial.back} strokeOpacity={rest.backOpacity} />
				<path ref={frontRef} d={initial.front} />
				<circle cx={CENTER} cy={CENTER} r={RADIUS} />
			</g>
		</svg>
	);
}
