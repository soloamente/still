"use client";

import { cn } from "@still/ui/lib/utils";
import {
	AlertDialog,
	AlertDialogBackdrop,
	AlertDialogClose,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import type { ReactNode } from "react";

import { SETTINGS_PILL_CLASS } from "@/components/profile/settings-rows";

/** Buttons on a `bg-card` dialog or card. */
export const SECONDARY_PILL_CLASS = cn(SETTINGS_PILL_CLASS, "bg-background");
export const DESTRUCTIVE_PILL_CLASS = cn(
	SECONDARY_PILL_CLASS,
	"text-destructive [@media(hover:hover)]:hover:bg-destructive/10",
);

export const DIALOG_BACKDROP_CLASS =
	"fixed inset-0 z-[249] bg-black/60 transition-opacity duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none";

/** Centered dialog; a drawer from the bottom edge on phones. */
export const DIALOG_CONTENT_CLASS = cn(
	"fixed z-[250] max-h-[92svh] overflow-y-auto overscroll-contain bg-card p-6 text-foreground outline-none motion-reduce:transition-none",
	"max-md:inset-x-0 max-md:bottom-0 max-md:rounded-t-[2rem] max-md:pb-[max(1.5rem,env(safe-area-inset-bottom))]",
	"max-md:transition-[translate] max-md:duration-300 max-md:ease-[cubic-bezier(0.32,0.72,0,1)] max-md:data-ending-style:translate-y-full max-md:data-starting-style:translate-y-full",
	"md:top-1/2 md:left-1/2 md:w-[min(92vw,28rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[2rem]",
	"md:transition-[opacity,scale] md:duration-200 md:data-ending-style:scale-96 md:data-starting-style:scale-96 md:data-ending-style:opacity-0 md:data-starting-style:opacity-0",
);

/** Buttons right on desktop, two equal thumb-sized halves on phones. */
export const DIALOG_FOOTER_CLASS =
	"mt-6 flex justify-end gap-2 max-md:*:h-12 max-md:*:flex-1";

/**
 * A button that asks before it acts. `onConfirm` runs with the dialog open;
 * throwing keeps it open so the patron can try again.
 */
export function SettingsConfirmButton({
	children,
	className,
	title,
	description,
	confirmLabel,
	onConfirm,
	"aria-label": ariaLabel,
}: {
	children: ReactNode;
	className?: string;
	title: string;
	description: ReactNode;
	confirmLabel: string;
	onConfirm: () => Promise<void>;
	"aria-label"?: string;
}) {
	return (
		<AlertDialog>
			<AlertDialogTrigger
				type="button"
				aria-label={ariaLabel}
				className={cn(SETTINGS_PILL_CLASS, "text-destructive", className)}
			>
				{children}
			</AlertDialogTrigger>
			<AlertDialogBackdrop className={DIALOG_BACKDROP_CLASS} />
			<AlertDialogContent className={DIALOG_CONTENT_CLASS}>
				<AlertDialogTitle className="text-balance font-semibold text-lg">
					{title}
				</AlertDialogTitle>
				<AlertDialogDescription className="mt-2 text-pretty text-muted-foreground text-sm leading-relaxed">
					{description}
				</AlertDialogDescription>
				<div className={DIALOG_FOOTER_CLASS}>
					<AlertDialogClose className={SECONDARY_PILL_CLASS}>
						Cancel
					</AlertDialogClose>
					<AlertDialogClose
						action={onConfirm}
						className={DESTRUCTIVE_PILL_CLASS}
						value="confirm"
					>
						{confirmLabel}
					</AlertDialogClose>
				</div>
			</AlertDialogContent>
		</AlertDialog>
	);
}
