"use client";

import { cn } from "@still/ui/lib/utils";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { canCreateWebGlContext } from "@/lib/can-create-web-gl-context";
import { detectSoftwareGpuRendering } from "@/lib/detect-software-gpu-rendering";
import { resolveProfileAccentColor } from "@/lib/profile-appearance";
import { profilePatronAvatarImageUrl } from "@/lib/profile-avatar";
import {
	fallbackWaveColor,
	mainColorFromPixels,
	mixWaveColor,
	TASTE_WAVE,
	tasteWaveDisorder,
	tasteWaveFrameAt,
	type WaveRgb,
	waveColorFromHex,
	waveColorPair,
} from "@/lib/taste-wave-model";
import {
	createTasteWaveRenderer,
	type TasteWaveRenderer,
} from "@/lib/taste-wave-renderer";

const PORTRAIT_SIZE = 64;
/** Portrait centre, in from each side of the stage. */
const PORTRAIT_INSET = 60;
const SAMPLE_SIZE = 24;
const RIPPLES_PER_SECOND = 1.5;
const MAX_FRAME_MS = 50;
/** A colour that arrives late turns into place over about three times this. */
const COLOR_EASE_MS = 160;
/** Past the blow and the count: only the swell is left. */
const AT_REST_MS = TASTE_WAVE.travelMs + TASTE_WAVE.settleMs;

/** Same-origin avatar proxy, so the canvas may read it. */
function sampleImageColor(image: HTMLImageElement): WaveRgb | null {
	try {
		const canvas = document.createElement("canvas");
		canvas.width = SAMPLE_SIZE;
		canvas.height = SAMPLE_SIZE;
		const ctx = canvas.getContext("2d", { willReadFrequently: true });
		if (!ctx) return null;
		ctx.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
		return mainColorFromPixels(
			ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data,
		);
	} catch {
		// A cross-origin redirect taints the canvas: the handle's own colour stands in.
		return null;
	}
}

function accentWaveColor(accent: string | null): WaveRgb | null {
	const hex = resolveProfileAccentColor(accent);
	return hex ? waveColorFromHex(hex) : null;
}

function StagePortrait({
	handle,
	side,
	onColor,
}: {
	handle: string;
	side: "left" | "right";
	onColor: (color: WaveRgb | null) => void;
}) {
	const [loaded, setLoaded] = useState(false);
	return (
		<span
			className="absolute top-1/2 flex -translate-y-1/2 items-center justify-center overflow-hidden rounded-full bg-background font-semibold text-foreground text-xl"
			style={{
				width: PORTRAIT_SIZE,
				height: PORTRAIT_SIZE,
				[side]: PORTRAIT_INSET - PORTRAIT_SIZE / 2,
			}}
		>
			{handle.slice(0, 1).toUpperCase()}
			{/* biome-ignore lint/performance/noImgElement: the pixels are sampled on load, so it must be the proxied original. */}
			<img
				src={profilePatronAvatarImageUrl(handle)}
				alt=""
				className={cn(
					"absolute inset-0 size-full object-cover",
					!loaded && "opacity-0",
				)}
				onLoad={(event) => {
					setLoaded(true);
					onColor(sampleImageColor(event.currentTarget));
				}}
			/>
		</span>
	);
}

/**
 * Head of Compare taste. A wave leaves each portrait while the comparison
 * loads; with the result they meet, and the pattern where they cross is
 * regular when the two diaries agree and broken when they do not.
 * Each wave has its patron's accent, or their photo's main colour without one.
 */
export function TasteWavesStage({
	viewerHandle,
	targetHandle,
	viewerAccent,
	targetAccent,
	percent,
	onMeet,
}: {
	viewerHandle: string;
	targetHandle: string;
	/** Saved accents; null when unset, or while the comparison loads. */
	viewerAccent: string | null;
	targetAccent: string | null;
	/** Null while the comparison loads. */
	percent: number | null;
	/** The waves have touched: the rest of the comparison may show. */
	onMeet: () => void;
}) {
	const reducedMotion = useReducedMotion() ?? false;
	const hostRef = useRef<HTMLDivElement>(null);
	const numberRef = useRef<HTMLSpanElement>(null);
	// Read on every frame, so a late photo recolours the waves without restarting them.
	const photoColorsRef = useRef<{
		viewer: WaveRgb | null;
		target: WaveRgb | null;
	}>({ viewer: null, target: null });
	const accentColorsRef = useRef({
		viewer: accentWaveColor(viewerAccent),
		target: accentWaveColor(targetAccent),
	});
	const onMeetRef = useRef(onMeet);
	const percentRef = useRef(percent);
	/** Draws again once the loop has ended. */
	const wakeRef = useRef<() => void>(() => {});

	useEffect(() => {
		onMeetRef.current = onMeet;
	}, [onMeet]);

	useEffect(() => {
		accentColorsRef.current = {
			viewer: accentWaveColor(viewerAccent),
			target: accentWaveColor(targetAccent),
		};
		wakeRef.current();
	}, [viewerAccent, targetAccent]);

	useEffect(() => {
		percentRef.current = percent;
		wakeRef.current();
	}, [percent]);

	useEffect(() => {
		const host = hostRef.current;
		if (!host) return;

		// Made here, not in JSX: a released context cannot be had again from the same canvas.
		const canvas = document.createElement("canvas");
		canvas.className = "absolute inset-0 size-full";
		let renderer: TasteWaveRenderer | null = null;
		// Probed here rather than in state, so the waves never start twice.
		if (canCreateWebGlContext() && !detectSoftwareGpuRendering()) {
			try {
				renderer = createTasteWaveRenderer(canvas);
			} catch (error) {
				console.error("[taste] waves could not start", error);
			}
		}
		if (renderer) host.prepend(canvas);

		// Without waves there is no journey to wait for: go straight to the number.
		const skipMs = reducedMotion
			? AT_REST_MS
			: renderer
				? 0
				: TASTE_WAVE.travelMs;
		let raf = 0;
		let last: number | null = null;
		let phase = 0;
		let shown: number | null = null;
		let resultAt = 0;
		let met = false;
		let colors: [WaveRgb, WaveRgb] | null = null;

		const tick = (now: number) => {
			const percentNow = percentRef.current;
			if (percentNow !== shown) {
				shown = percentNow;
				resultAt = now;
				met = false;
			}
			const frame = tasteWaveFrameAt(
				shown === null ? null : now - resultAt + skipMs,
			);
			if (frame.met && !met) {
				met = true;
				onMeetRef.current();
			}

			const dt = last === null ? 0 : Math.min(now - last, MAX_FRAME_MS);
			last = now;
			if (!reducedMotion)
				phase += (dt / 1000) * RIPPLES_PER_SECOND * Math.PI * 2 * frame.speed;

			if (numberRef.current) {
				numberRef.current.textContent =
					shown === null ? "" : `${Math.round(shown * frame.count)}%`;
				// Comes up as the blow fades; over the full white seam it could not be read.
				numberRef.current.style.opacity = String(
					frame.met ? (1 - frame.strike) ** 2 : 0,
				);
			}

			const width = host.clientWidth;
			const wanted = waveColorPair(
				accentColorsRef.current.viewer ??
					photoColorsRef.current.viewer ??
					fallbackWaveColor(viewerHandle),
				accentColorsRef.current.target ??
					photoColorsRef.current.target ??
					fallbackWaveColor(targetHandle),
			);
			const turn = reducedMotion ? 1 : 1 - Math.exp(-dt / COLOR_EASE_MS);
			colors = colors
				? [
						mixWaveColor(colors[0], wanted[0], turn),
						mixWaveColor(colors[1], wanted[1], turn),
					]
				: wanted;
			const rim = PORTRAIT_SIZE / 2;
			renderer?.draw({
				width,
				height: host.clientHeight,
				centers: [PORTRAIT_INSET, width - PORTRAIT_INSET],
				portraitRadius: rim,
				front: rim + frame.front * (width / 2 - PORTRAIT_INSET - rim),
				phase,
				strike: frame.strike,
				reveal: Math.min(1, frame.count * 1.5),
				disorder: shown === null ? 0 : tasteWaveDisorder(shown),
				colors,
			});

			// The water moves for as long as the dialog is open; the browser pauses
			// it in a hidden tab. With no waves, or no motion wanted, one state is enough.
			const still =
				reducedMotion || (!renderer && (shown === null || frame.done));
			raf = still ? 0 : requestAnimationFrame(tick);
		};
		const wake = () => {
			if (raf === 0) raf = requestAnimationFrame(tick);
		};
		wakeRef.current = wake;
		const observer = new ResizeObserver(wake);
		observer.observe(host);
		wake();

		return () => {
			cancelAnimationFrame(raf);
			wakeRef.current = () => {};
			observer.disconnect();
			renderer?.destroy();
			canvas.remove();
		};
	}, [reducedMotion, viewerHandle, targetHandle]);

	const setPhotoColor = (side: "viewer" | "target", color: WaveRgb | null) => {
		photoColorsRef.current = { ...photoColorsRef.current, [side]: color };
		wakeRef.current();
	};

	return (
		<div ref={hostRef} className="relative h-48 w-full" aria-hidden>
			<StagePortrait
				key={`viewer-${viewerHandle}`}
				handle={viewerHandle}
				side="left"
				onColor={(color) => setPhotoColor("viewer", color)}
			/>
			<StagePortrait
				key={`target-${targetHandle}`}
				handle={targetHandle}
				side="right"
				onColor={(color) => setPhotoColor("target", color)}
			/>
			<span
				ref={numberRef}
				className="absolute inset-0 flex items-center justify-center font-semibold text-5xl tabular-nums tracking-tight opacity-0 sm:text-6xl"
			/>
		</div>
	);
}
