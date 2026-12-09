"use client";

import { motion, useReducedMotion } from "motion/react";
import { useId } from "react";

import type { DeviceKind } from "@/lib/me-security-api";

type ScreenProps = {
	gradientId: string;
	x: number;
	y: number;
	width: number;
	height: number;
	rx: number;
	delay: number;
};

/** Screen glass with a slow brightness breathe — the "device is on" cue. */
function Screen({ gradientId, x, y, width, height, rx, delay }: ScreenProps) {
	const reduceMotion = useReducedMotion();
	return (
		<motion.rect
			animate={reduceMotion ? undefined : { opacity: [0.7, 1, 0.7] }}
			fill={`url(#${gradientId})`}
			height={height}
			rx={rx}
			transition={{
				duration: 4,
				ease: "easeInOut",
				repeat: Number.POSITIVE_INFINITY,
				delay,
			}}
			width={width}
			x={x}
			y={y}
		/>
	);
}

const BODY_FILL = "var(--color-muted-foreground)";

/** Decorative drawing for a device card; the card text carries the meaning. */
export function DeviceArt({
	kind,
	delay = 0,
}: {
	kind: DeviceKind;
	delay?: number;
}) {
	const gradientId = `device-screen-${useId().replaceAll(":", "")}`;
	const gradient = (
		<defs>
			<linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="1">
				<stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.55" />
				<stop
					offset="100%"
					stopColor="var(--color-accent)"
					stopOpacity="0.55"
				/>
			</linearGradient>
		</defs>
	);
	const screen = (
		x: number,
		y: number,
		width: number,
		height: number,
		rx: number,
	) => (
		<Screen
			delay={delay}
			gradientId={gradientId}
			height={height}
			rx={rx}
			width={width}
			x={x}
			y={y}
		/>
	);

	switch (kind) {
		case "phone":
			return (
				<svg
					aria-hidden
					role="presentation"
					className="h-16 w-auto"
					viewBox="0 0 36 64"
				>
					{gradient}
					<rect
						fill={BODY_FILL}
						fillOpacity="0.25"
						height="64"
						rx="9"
						width="36"
					/>
					{screen(3, 4, 30, 56, 6)}
				</svg>
			);
		case "tablet":
			return (
				<svg
					aria-hidden
					role="presentation"
					className="h-16 w-auto"
					viewBox="0 0 52 66"
				>
					{gradient}
					<rect
						fill={BODY_FILL}
						fillOpacity="0.25"
						height="66"
						rx="9"
						width="52"
					/>
					{screen(4, 4, 44, 58, 5)}
				</svg>
			);
		case "desktop":
			return (
				<svg
					aria-hidden
					role="presentation"
					className="h-16 w-auto"
					viewBox="0 0 92 70"
				>
					{gradient}
					<rect
						fill={BODY_FILL}
						fillOpacity="0.25"
						height="54"
						rx="7"
						width="92"
					/>
					{screen(4, 4, 84, 46, 4)}
					<rect
						fill={BODY_FILL}
						fillOpacity="0.3"
						height="10"
						width="10"
						x="41"
						y="54"
					/>
					<rect
						fill={BODY_FILL}
						fillOpacity="0.3"
						height="4"
						rx="2"
						width="36"
						x="28"
						y="64"
					/>
				</svg>
			);
		case "laptop":
			return (
				<svg
					aria-hidden
					role="presentation"
					className="h-16 w-auto"
					viewBox="0 0 92 58"
				>
					{gradient}
					<rect
						fill={BODY_FILL}
						fillOpacity="0.25"
						height="50"
						rx="7"
						width="76"
						x="8"
					/>
					{screen(12, 4, 68, 42, 4)}
					<rect
						fill={BODY_FILL}
						fillOpacity="0.35"
						height="7"
						rx="3"
						width="92"
						y="51"
					/>
				</svg>
			);
		default:
			return (
				<svg
					aria-hidden
					role="presentation"
					className="h-16 w-auto"
					viewBox="0 0 70 54"
				>
					{gradient}
					<rect
						fill={BODY_FILL}
						fillOpacity="0.25"
						height="54"
						rx="8"
						width="70"
					/>
					{screen(4, 4, 62, 46, 5)}
				</svg>
			);
	}
}
