"use client";

import { cn } from "@still/ui/lib/utils";
import {
	Dialog,
	DialogBackdrop,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@ui-sdk/react/dialog";

import {
	LANDING_MAIN_PILL_CLASS,
	LANDING_QUIET_PILL_CLASS,
} from "@/app/_marketing/landing-sign-up-link";
import {
	DIALOG_BACKDROP_CLASS,
	DIALOG_CONTENT_CLASS,
	DIALOG_FOOTER_CLASS,
} from "@/components/profile/settings-confirm";

/** Before Devoted checkout: what you get today, and what isn't ready. */
export function PricingDevotedConfirmDialog({
	open,
	coming,
	onCancel,
	onConfirm,
}: {
	open: boolean;
	coming: readonly string[];
	onCancel: () => void;
	onConfirm: () => void;
}) {
	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) onCancel();
			}}
		>
			<DialogBackdrop className={DIALOG_BACKDROP_CLASS} />
			<DialogContent
				data-lenis-prevent
				className={cn(
					"landing-canvas",
					DIALOG_CONTENT_CLASS,
					"font-sans md:w-[min(92vw,32rem)] md:p-8",
				)}
			>
				<DialogTitle className="text-balance font-semibold text-2xl leading-tight tracking-tight">
					Support Sense with Devoted
				</DialogTitle>
				<DialogDescription className="mt-3 text-pretty text-base text-foreground/80 leading-relaxed">
					Today you get everything in Immersed, plus a ring and card only
					Devoted has.
				</DialogDescription>
				{coming.length > 0 ? (
					<div className="mt-5 rounded-3xl bg-background p-5 text-base">
						<p className="font-medium">Not ready yet, with no dates</p>
						<ul className="mt-2 grid gap-1 text-foreground/75">
							{coming.map((name) => (
								<li key={name}>{name}</li>
							))}
						</ul>
					</div>
				) : null}
				<div className={DIALOG_FOOTER_CLASS}>
					<button
						type="button"
						onClick={onCancel}
						className={cn(LANDING_QUIET_PILL_CLASS, "cursor-pointer")}
					>
						Not now
					</button>
					<button
						type="button"
						onClick={onConfirm}
						className={cn(LANDING_MAIN_PILL_CLASS, "cursor-pointer")}
					>
						Choose Devoted
					</button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
