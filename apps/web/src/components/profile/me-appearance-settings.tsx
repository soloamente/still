"use client";

import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import { useCallback, useId } from "react";

import { useAppThemeShell } from "@/components/app/app-theme-shell";
import { usePatronEntitlements } from "@/components/plans/use-patron-entitlements";
import {
	APP_THEME_LIST,
	type AppThemeClass,
	type AppThemeDefinition,
	appThemeTier,
	appThemeTierLabel,
	isAppThemeLight,
} from "@/lib/app-themes";
import { revealAppTheme } from "@/lib/reveal-app-theme";

/** Posters of the Continue watching row, by their left edge. */
const PREVIEW_POSTERS_X = [10, 25, 40, 55, 70, 85, 100] as const;

/**
 * Home in miniature, painted in one palette: header, the row of wide cards with
 * its neighbours peeking in, then the Continue watching card. The artwork drifts
 * inside its frame on hover.
 */
function ThemeHomePreview({ def }: { def: AppThemeDefinition }) {
	const { canvas, raised, accent } = def.preview;
	const id = useId();
	const artId = `${id}-art`;
	const meltId = `${id}-melt`;
	const glowId = `${id}-glow`;
	// Palettes only ship surface colors. Ink follows light vs dark.
	const ink = isAppThemeLight(def.className) ? "#141414" : "#f5f5f5";
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 120 86"
			preserveAspectRatio="xMidYMid slice"
			className="block size-full"
			style={{ background: canvas, color: ink }}
		>
			<defs>
				<linearGradient id={artId} x1="0" y1="0" x2="1" y2="1">
					<stop offset="0" stopColor={accent} stopOpacity="0.95" />
					<stop offset="1" stopColor={accent} stopOpacity="0.45" />
				</linearGradient>
				<linearGradient id={meltId} x1="0" y1="0" x2="0" y2="1">
					<stop offset="0.3" stopColor="#0d0c0c" stopOpacity="0" />
					<stop offset="0.8" stopColor="#0d0c0c" stopOpacity="0.8" />
				</linearGradient>
				{/* The current card's colour behind the header and the row. */}
				<linearGradient id={glowId} x1="0" y1="0" x2="0" y2="1">
					<stop offset="0.4" stopColor={accent} stopOpacity="0.28" />
					<stop offset="1" stopColor={accent} stopOpacity="0" />
				</linearGradient>
			</defs>
			<rect x="-4" y="-4" width="128" height="62" fill={`url(#${glowId})`} />

			{/* Header: browse pill, search, profile. */}
			<rect x="5" y="4.5" width="27" height="6" rx="3" fill={canvas} />
			<rect x="5.8" y="5.3" width="9.5" height="4.4" rx="2.2" fill={raised} />
			<rect x="43" y="4.5" width="34" height="6" rx="3" fill={raised} />
			<circle cx="104" cy="7.5" r="3" fill={raised} />
			<g className="fill-current">
				<g className="opacity-60">
					<rect x="8" y="6.9" width="5" height="1.2" rx="0.6" />
				</g>
				<g className="opacity-30">
					<rect x="17.6" y="6.9" width="4.5" height="1.2" rx="0.6" />
					<rect x="24.4" y="6.9" width="5" height="1.2" rx="0.6" />
					<circle cx="46.8" cy="7.5" r="1.1" />
					<rect x="49.6" y="6.9" width="10" height="1.2" rx="0.6" />
					<circle cx="112" cy="7.5" r="3" />
				</g>
			</g>

			<g className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out motion-safe:group-hover:group-has-enabled:-translate-y-1">
				{/* Wide cards: the current one and its neighbours. */}
				{[-68, 101].map((x) => (
					<g key={x}>
						<rect x={x} y="15" width="87" height="41" rx="5" fill="#0d0c0c" />
						<rect
							x={x}
							y="15"
							width="87"
							height="41"
							rx="5"
							fill={accent}
							fillOpacity="0.4"
						/>
					</g>
				))}
				<rect x="21.5" y="15" width="77" height="41" rx="5" fill="#0d0c0c" />
				<rect
					x="21.5"
					y="15"
					width="77"
					height="41"
					rx="5"
					fill={`url(#${artId})`}
				/>
				<circle cx="76" cy="25" r="4.5" fill="#fff" fillOpacity="0.3" />
				<rect
					x="21.5"
					y="15"
					width="77"
					height="41"
					rx="5"
					fill={`url(#${meltId})`}
				/>
				<g fill="#fff">
					<rect x="46" y="37.5" width="28" height="4" rx="2" />
					<rect
						x="51"
						y="43.8"
						width="18"
						height="1.4"
						rx="0.7"
						fillOpacity="0.55"
					/>
					<rect x="47" y="47.8" width="19.5" height="4.6" rx="2.3" />
					<circle cx="70.6" cy="50.1" r="2.3" fillOpacity="0.28" />
				</g>

				{/* Continue watching. */}
				<rect x="5" y="60" width="110" height="40" rx="5" fill={raised} />
				<g className="fill-current">
					<rect
						x="10"
						y="64"
						width="21"
						height="1.8"
						rx="0.9"
						className="opacity-50"
					/>
					<g className="opacity-12">
						{PREVIEW_POSTERS_X.map((x) => (
							<rect key={x} x={x} y="69" width="13" height="19.5" rx="2.6" />
						))}
					</g>
				</g>
			</g>
		</svg>
	);
}

/** Appearance — named color palettes. Grayscale picture prefs live in the Picture section. */
export function MeAppearanceSettings({
	appTheme,
	onAppThemeChange,
}: {
	appTheme: AppThemeClass;
	onAppThemeChange: (next: AppThemeClass) => void;
}) {
	const { hasFeature } = usePatronEntitlements();
	const hasAllThemes = hasFeature("all_themes");
	const { applyThemeSelection } = useAppThemeShell();

	const handleThemePick = useCallback(
		(next: AppThemeClass, tile: DOMRect) => {
			if (appThemeTier(next) === "pro" && !hasAllThemes) return;
			// New palette grows out of the picked tile (instant under reduced motion).
			revealAppTheme(tile, () => {
				applyThemeSelection(next);
				onAppThemeChange(next);
			});
		},
		[applyThemeSelection, hasAllThemes, onAppThemeChange],
	);

	return (
		<fieldset className="m-0 grid grid-cols-2 gap-3 border-0 p-0 sm:grid-cols-3">
			<legend className="sr-only">Color theme</legend>
			{APP_THEME_LIST.map((def) => {
				// Form snapshot only — `useTheme()` is unset on the server and
				// already live on the client (hydration mismatch on the radio).
				const selected = appTheme === def.className;
				const locked = def.tier === "pro" && !hasAllThemes;
				const inputId = `app-theme-${def.className}`;
				return (
					<label
						key={def.className}
						htmlFor={inputId}
						className={cn(
							// Raised tile on canvas panel — `rounded-xl` sits concentrically inside
							// the settings group (`rounded-mobbin-3xl` + 12px padding).
							"group relative flex cursor-pointer flex-col gap-3 rounded-xl bg-card p-2.5 text-left transition-colors duration-200 ease-out motion-reduce:transition-none",
							locked && "cursor-not-allowed opacity-55",
							"has-focus-visible:outline-none has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background",
							selected
								? "bg-foreground/8 text-foreground"
								: "text-muted-foreground [@media(hover:hover)]:hover:bg-foreground/5 [@media(hover:hover)]:hover:text-foreground/90",
						)}
					>
						<input
							id={inputId}
							type="radio"
							name="app-theme"
							className="sr-only"
							checked={selected}
							disabled={locked}
							onChange={(event) => {
								// The radio is `sr-only` — reveal from the whole tile instead.
								const tile = event.currentTarget.closest("label");
								if (!tile) return;
								handleThemePick(def.className, tile.getBoundingClientRect());
							}}
						/>
						{/* Selected cue — soft disc, no border/ring chrome. */}
						{selected ? (
							<span
								className="absolute top-3 right-3 flex size-5 items-center justify-center rounded-full bg-background"
								aria-hidden
							>
								<span className="block size-2 rounded-full bg-foreground" />
							</span>
						) : null}
						{/* Home in this palette, distinct from the tile surface. */}
						<span className="block aspect-[120/86] w-full overflow-clip rounded-lg">
							<ThemeHomePreview def={def} />
						</span>
						<span className="flex flex-col gap-1 px-1 pb-1">
							<span className="flex flex-wrap items-center gap-2 font-medium text-sm">
								{def.label}
								{def.tier === "pro" ? (
									<span className="rounded-full bg-background px-2 py-0.5 font-medium text-[11px] text-muted-foreground uppercase tracking-wide">
										{appThemeTierLabel(def.tier)}
									</span>
								) : null}
							</span>
							{locked ? (
								<Link
									href="/pricing#immersed"
									className="w-fit font-medium text-foreground text-xs underline-offset-4 [@media(hover:hover)]:hover:underline"
									onClick={(event) => event.stopPropagation()}
								>
									Upgrade
								</Link>
							) : null}
						</span>
					</label>
				);
			})}
		</fieldset>
	);
}
