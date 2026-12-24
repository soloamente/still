import { cn } from "@still/ui/lib/utils";
import type { Ref } from "react";

/**
 * Darkens the page behind a trailer sheet once the sheet has landed, and lifts
 * as it leaves. A sibling of `Drawer.Overlay`: the keyframes in
 * `signature-effects.css` also keep Radix Presence from unmounting it early.
 */
export function HouseLights({
	ref,
	open,
	className,
}: {
	/** Radix Presence attaches a ref to watch the exit animation. */
	ref?: Ref<HTMLDivElement>;
	open: boolean;
	/** Stacking: must match the overlay. */
	className?: string;
}) {
	return (
		<div
			ref={ref}
			aria-hidden
			data-state={open ? "open" : "closed"}
			className={cn(
				"house-lights pointer-events-none fixed inset-0",
				className,
			)}
		/>
	);
}
