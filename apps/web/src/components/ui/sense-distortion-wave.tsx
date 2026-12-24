"use client";

import {
	DistortionWave,
	type DistortionWaveHandle,
	type DistortionWaveProps,
	type PaletteName,
} from "distortion-waves";
import { useTheme } from "next-themes";
import { type Ref, useEffect, useRef, useState } from "react";

import {
	appThemeSearchBorderBeamColor,
	DEFAULT_APP_THEME_CLASS,
	resolveAppTheme,
} from "@/lib/app-themes";

export type SenseDistortionWaveHandle = DistortionWaveHandle;

/**
 * The wave's root is `display: grid` and wraps children in a content layer.
 * Add this to a wave that replaces a flex column so the layer keeps the column
 * (and its `min-h-0` scroll child) and fills the root's height.
 */
export const SENSE_WAVE_FLEX_COLUMN_CLASSNAME =
	"grid-rows-[minmax(0,1fr)] [&>[data-dw-layer=content]]:flex [&>[data-dw-layer=content]]:min-h-0 [&>[data-dw-layer=content]]:flex-col";

/**
 * The theme's beam palette, so the wave matches the search `BorderBeam`.
 * `mono` themes (Calm, Lucid) get `colorful`: a grey wave reads as a glitch, not a moment.
 */
export function useSenseWavePalette(): PaletteName {
	const { theme, resolvedTheme } = useTheme();
	const [isHydrated, setIsHydrated] = useState(false);
	useEffect(() => setIsHydrated(true), []);
	const appTheme = resolveAppTheme(
		isHydrated ? (resolvedTheme ?? theme) : DEFAULT_APP_THEME_CLASS,
	);
	const beam = appThemeSearchBorderBeamColor(appTheme);
	return beam === "mono" ? "colorful" : beam;
}

type SenseDistortionWaveProps = Omit<DistortionWaveProps, "palette"> & {
	ref?: Ref<SenseDistortionWaveHandle>;
};

/**
 * Libraries.dev `DistortionWave` with Sense's palette. Drive it with
 * `ref.current.play({ source })` (no `revealed`) to pass a wave over what is
 * there; content that changes while the wave is out is carried by it (`live`).
 * Reduced motion and browsers without WebGL 2 get the library's crossfade.
 */
export function SenseDistortionWave({
	ref,
	...props
}: SenseDistortionWaveProps) {
	const palette = useSenseWavePalette();
	return <DistortionWave ref={ref} palette={palette} {...props} />;
}

const PAGE_WAVE_EVENT = "sense:page-wave";

interface PageWaveRequest {
	/** Where the wave leaves from, in viewport CSS pixels. */
	source: { x: number; y: number; w: number; h: number } | null;
}

/**
 * Sends one wave across the whole page from `source` (the pressed button),
 * the way the old glass sweep crossed it. Measured now, so the button may
 * unmount right after (a dialog closing). Needs `<PageWaveHost />` mounted.
 */
export function playPageWave(source?: Element | null): void {
	if (typeof window === "undefined") return;
	const rect = source?.getBoundingClientRect();
	const detail: PageWaveRequest = {
		source:
			rect && rect.width > 0 && rect.height > 0
				? { x: rect.left, y: rect.top, w: rect.width, h: rect.height }
				: null,
	};
	window.dispatchEvent(new CustomEvent(PAGE_WAVE_EVENT, { detail }));
}

/**
 * The one full-viewport wave, above every dialog. It pictures nothing
 * (`capture={false}`): over the page the library draws the wave's colour,
 * rim and particles alone and leaves the page showing everywhere else, so it
 * keeps going while the dialog that started it closes.
 */
export function PageWaveHost() {
	const waveRef = useRef<DistortionWaveHandle>(null);
	const palette = useSenseWavePalette();

	useEffect(() => {
		const onWave = (event: Event) => {
			const { source } = (event as CustomEvent<PageWaveRequest>).detail ?? {
				source: null,
			};
			waveRef.current?.play({ source: source ?? undefined });
		};
		window.addEventListener(PAGE_WAVE_EVENT, onWave);
		return () => window.removeEventListener(PAGE_WAVE_EVENT, onWave);
	}, []);

	return (
		<DistortionWave
			ref={waveRef}
			aria-hidden
			type="center"
			palette={palette}
			capture={false}
			prewarm={false}
			live={false}
			cornerRadius={0}
			className="pointer-events-none fixed inset-0 z-[600]"
		/>
	);
}
