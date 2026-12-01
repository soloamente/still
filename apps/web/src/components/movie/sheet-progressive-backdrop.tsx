"use client";

import { cn } from "@still/ui/lib/utils";
import type { CSSProperties, Ref } from "react";
import {
	SHEET_BACKDROP_BLUR_STEPS,
	SHEET_BACKDROP_GRADIENT,
	sheetBackdropBlurMask,
} from "@/lib/sheet-backdrop";

/**
 * Light gradient + progressive blur behind a sheet (vaunblu/lab `sheet-backdrop`).
 *
 * Rendered as a sibling of `Drawer.Overlay` inside `Drawer.Portal`: Vaul fades
 * the overlay's own opacity, and opacity on a shared parent would cut the
 * backdrop-filter off from the page behind it. So each layer fades itself
 * (300ms, see `.sheet-progressive-backdrop` in globals.css), and the root runs
 * a same-length no-op animation so Radix Presence keeps it mounted through the
 * close fade. Taps fall through to the transparent overlay above.
 */
export function SheetProgressiveBackdrop({
	ref,
	open,
	className,
}: {
	/** Radix Presence/Portal attach a ref to watch the exit animation. */
	ref?: Ref<HTMLDivElement>;
	open: boolean;
	/** Stacking (`z-50` / `z-[60]` / `z-[255]`) — must match the overlay. */
	className?: string;
}) {
	return (
		<div
			ref={ref}
			aria-hidden
			data-state={open ? "open" : "closed"}
			className={cn(
				"sheet-progressive-backdrop pointer-events-none fixed inset-0",
				className,
			)}
		>
			{SHEET_BACKDROP_BLUR_STEPS.map((step) => {
				const mask = sheetBackdropBlurMask(step.reach);
				const style: CSSProperties = {
					backdropFilter: `blur(${step.blur}px)`,
					WebkitBackdropFilter: `blur(${step.blur}px)`,
					maskImage: mask,
					WebkitMaskImage: mask,
				};
				return (
					<div
						key={step.blur}
						className="sheet-progressive-backdrop__layer absolute inset-0"
						style={style}
					/>
				);
			})}
			<div
				className="sheet-progressive-backdrop__layer absolute inset-0"
				style={{ background: SHEET_BACKDROP_GRADIENT }}
			/>
		</div>
	);
}
