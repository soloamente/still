"use client";

import { XmarkGlyph18 } from "@still/ui/icons/nucleo-ui/XmarkGlyph18";
import { cn } from "@still/ui/lib/utils";
import {
	Dialog,
	DialogBackdrop,
	DialogContent,
	DialogTitle,
} from "@ui-sdk/react/dialog";
import { usePathname } from "next/navigation";
import { type ReactNode, type RefObject, useState } from "react";

import { useMeAccountBarActions } from "@/components/profile/me-account-bar-actions-context";
import { MeAccountNav } from "@/components/profile/me-account-nav";
import { MeAccountSaveBar } from "@/components/profile/me-account-save-bar";
import { DIALOG_BACKDROP_CLASS } from "@/components/profile/settings-confirm";
import { EdgeAura } from "@/components/ui/edge-aura";
import {
	ME_ACCOUNT_NAV_ITEMS,
	resolveMeAccountNavPath,
} from "@/lib/me-account-nav";
import { overlayRootIsBusy, setOverlayRoot } from "@/lib/overlay-root";
import { useErrorToastCount } from "@/lib/use-error-toast-count";
import { useSheetScrollFades } from "@/lib/use-sheet-scroll-fades";

/** One fixed box, so switching sections never resizes it. */
const PANEL_CLASS = cn(
	"fixed inset-0 z-[240] m-auto h-[min(calc(100svh-3rem),52rem)] w-[min(calc(100vw-3rem),67rem)] overflow-hidden rounded-[2rem] bg-background p-0 text-foreground outline-none",
	"transition-[opacity,scale] duration-200 ease-out data-ending-style:scale-[0.98] data-starting-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
);

const FADE_CLASS =
	"pointer-events-none absolute inset-x-0 z-10 h-10 from-card to-card/0 transition-opacity duration-200 motion-reduce:transition-none";

/** Settings on desktop: sections on the left, the open one scrolling on the right. */
export function SettingsDialog({
	children,
	scrollRef,
	nudges,
	onNudge,
	onClosed,
}: {
	children: ReactNode;
	scrollRef: RefObject<HTMLDivElement | null>;
	nudges: number;
	/** Closing was refused because something is unsaved. */
	onNudge: () => void;
	/** The closing animation has finished. */
	onClosed: () => void;
}) {
	const [open, setOpen] = useState(true);
	const errors = useErrorToastCount();
	const { actions } = useMeAccountBarActions();
	const hasUnsaved = Boolean(actions && (actions.canSave || actions.saving));
	const path = resolveMeAccountNavPath(usePathname() ?? "");
	const label =
		ME_ACCOUNT_NAV_ITEMS.find((item) => item.href === path)?.label ??
		"Settings";
	const { showHeaderFade, showFooterFade } = useSheetScrollFades(
		scrollRef,
		true,
		path,
	);

	return (
		<Dialog
			open={open}
			onOpenChange={(next, details) => {
				// A photo editor or confirmation above takes this Escape for itself.
				if (overlayRootIsBusy()) details.cancel();
				else setOpen(next);
			}}
			dismissible={!hasUnsaved}
			onDismissAttempt={() => {
				if (!overlayRootIsBusy()) onNudge();
			}}
			onOpenChangeComplete={(isOpen) => {
				if (!isOpen) onClosed();
			}}
		>
			<DialogBackdrop className={DIALOG_BACKDROP_CLASS} />
			<DialogContent
				className={PANEL_CLASS}
				initialFocus='[aria-current="page"]'
				data-lenis-prevent
			>
				<DialogTitle className="sr-only">Settings</DialogTitle>
				<div className="flex size-full">
					<aside className="w-59 shrink-0 overflow-y-auto overscroll-contain p-3 pt-4 [scrollbar-width:none]">
						<MeAccountNav />
					</aside>
					{/* Floats on the dialog: 10px gap, so 2rem outside is 22px inside. */}
					<div className="relative my-2.5 mr-2.5 flex min-w-0 flex-1 flex-col overflow-hidden rounded-[1.375rem] bg-card">
						<header className="flex h-18 shrink-0 items-center justify-between gap-4 pr-4 pl-12">
							<h2 className="truncate font-semibold text-foreground text-xl tracking-tight">
								{label}
							</h2>
							<button
								type="button"
								aria-label="Close settings"
								onClick={() => (hasUnsaved ? onNudge() : setOpen(false))}
								className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-background text-foreground outline-none transition-[background-color,scale] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.96] motion-reduce:active:scale-100 [@media(hover:hover)]:hover:bg-foreground/10"
							>
								<XmarkGlyph18 aria-hidden className="size-4" />
							</button>
						</header>
						<div className="relative min-h-0 flex-1">
							<div
								ref={scrollRef}
								className="flex h-full flex-col overflow-y-auto overflow-x-hidden overscroll-contain px-6 pt-2 [scrollbar-width:none]"
							>
								{children}
							</div>
							<div
								aria-hidden
								className={cn(
									FADE_CLASS,
									"top-0 bg-linear-to-b",
									!showHeaderFade && "opacity-0",
								)}
							/>
							<div
								aria-hidden
								className={cn(
									FADE_CLASS,
									"bottom-0 bg-linear-to-t",
									!showFooterFade && "opacity-0",
								)}
							/>
						</div>
						<MeAccountSaveBar inDialog nudges={nudges} />
					</div>
				</div>
				{/* Gone while closing: the dialog waits for animations inside it. */}
				{open && nudges > 0 ? (
					<EdgeAura key={`unsaved-${nudges}`} tone="warning" />
				) : null}
				{open && errors > 0 ? (
					<EdgeAura key={`error-${errors}`} tone="error" />
				) : null}
				{/* Photo editor, date picker and typed confirmations render here. */}
				<div ref={setOverlayRoot} />
			</DialogContent>
		</Dialog>
	);
}
