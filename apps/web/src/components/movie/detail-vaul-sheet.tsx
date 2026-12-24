"use client";

import { cn } from "@still/ui/lib/utils";
import { useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { useCallback } from "react";
import { Drawer } from "vaul";
import {
	APP_DETAIL_DRAWER_CONTENT_CLASSNAME,
	MOVIE_DETAIL_DRAWER_BODY_CLASSNAME,
	MOVIE_DETAIL_DRAWER_CONTENT_CLASSNAME,
	MOVIE_DETAIL_DRAWER_HANDLE_CLASSNAME,
	MOVIE_DETAIL_DRAWER_HANDLE_GRIP_CLASSNAME,
	MOVIE_DETAIL_NESTED_DRAWER_CONTENT_CLASSNAME,
} from "@/lib/detail-vaul-drawer";
import { useDismissSheetOnRouteChange } from "@/lib/use-dismiss-sheet-on-route-change";
import { useDrawerStackParentDepth } from "@/lib/use-drawer-stack-parent-depth";
import { useLockDrawerScroll } from "@/lib/use-lock-drawer-scroll";
import { useSoftwareGpuRendering } from "@/lib/use-software-gpu-rendering";
import { HouseLights } from "./house-lights";
import { SheetProgressiveBackdrop } from "./sheet-progressive-backdrop";

/**
 * GPU: transparent overlay (tap target only) above `SheetProgressiveBackdrop`.
 * Software: opaque scrim, since stacked blur would repaint the full viewport.
 */
const OVERLAY_CLASSNAME_GPU =
	"fixed inset-0 z-50 overscroll-contain bg-transparent";
const OVERLAY_CLASSNAME_SOFTWARE =
	"fixed inset-0 z-50 overscroll-contain bg-absolute-black/90";
const APP_OVERLAY_CLASSNAME_GPU =
	"fixed inset-0 z-[60] overscroll-contain bg-transparent";
const APP_OVERLAY_CLASSNAME_SOFTWARE =
	"fixed inset-0 z-[60] overscroll-contain bg-absolute-black/90";
const NESTED_OVERLAY_CLASSNAME =
	"fixed inset-0 z-60 overscroll-contain bg-absolute-black/50";

/** Drag rail with optional left/right chrome on the same row as the grip. */
function DetailVaulDrawerHandleRow({
	handleLeading,
	handleTrailing,
}: {
	handleLeading?: ReactNode;
	handleTrailing?: ReactNode;
}) {
	const hasAccessory = Boolean(handleLeading || handleTrailing);

	return (
		<div
			className={cn(
				"relative w-full shrink-0",
				// Extra inset when chrome shares the handle row — avoids flush top edge.
				hasAccessory && "pt-4 pb-2",
			)}
		>
			<Drawer.Handle
				className={cn(
					MOVIE_DETAIL_DRAWER_HANDLE_CLASSNAME,
					hasAccessory && "mt-0 min-h-12",
				)}
				aria-label="Drag sheet"
			>
				<span
					className={MOVIE_DETAIL_DRAWER_HANDLE_GRIP_CLASSNAME}
					aria-hidden
				/>
			</Drawer.Handle>
			{hasAccessory ? (
				<div className="pointer-events-none absolute inset-0 grid grid-cols-[minmax(0,1fr)_3rem_minmax(0,1fr)] items-center gap-2 px-3 md:px-4 md:pt-3">
					<div className="pointer-events-auto min-w-0 justify-self-start">
						{handleLeading}
					</div>
					<div aria-hidden />
					<div className="pointer-events-auto flex justify-self-end">
						{handleTrailing}
					</div>
				</div>
			) : null}
		</div>
	);
}

/**
 * Vaul filmography / cast sheet — drag the handle to move or dismiss; scroll uses the
 * full sheet width (`data-vaul-no-drag` on the scrollport). Grip styling is ours only —
 * see `[data-still-detail-drawer] [data-vaul-handle]` in globals.css.
 */
export function DetailVaulSheet({
	open,
	onOpenChange,
	title,
	description,
	nested = false,
	/** App routes with tab bar — overlay + sheet at `z-[60]`. */
	appStack = false,
	/**
	 * Diary episode dialog is `z-[250]` on `document.body`. This open path paints
	 * the Vaul overlay and sheet above that layer.
	 */
	aboveAppModal = false,
	scrollLock = open,
	/**
	 * When false, keep the sheet open across Next pathname changes (legal policy
	 * swaps that remount a peer route). Default true for filmography-style sheets.
	 */
	dismissOnRouteChange = true,
	/** Dims the page and the sheet while something plays (trailers). */
	houseLights = false,
	trigger,
	/** Left slot aligned with the drag handle row (e.g. patron avatar in review reader). */
	handleLeading,
	/** Right slot aligned with the drag handle row (e.g. icon actions). */
	handleTrailing,
	children,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description?: string;
	nested?: boolean;
	appStack?: boolean;
	/** Paint overlay and sheet above an app modal (`z-[250]`). */
	aboveAppModal?: boolean;
	/** When nested opens on top of a parent sheet, keep Lenis locked for either. */
	scrollLock?: boolean;
	dismissOnRouteChange?: boolean;
	houseLights?: boolean;
	trigger?: ReactNode;
	handleLeading?: ReactNode;
	handleTrailing?: ReactNode;
	children: ReactNode;
}) {
	useLockDrawerScroll(scrollLock ?? open);
	const reduceMotion = useReducedMotion();
	const softwareGpu = useSoftwareGpuRendering();
	// Vaul scales `[data-vaul-drawer-wrapper]` (AppShell) for depth under the dimmed scrim.
	const shouldScaleBackground = !reduceMotion;
	useDrawerStackParentDepth(open && shouldScaleBackground);
	const showProgressiveBackdrop = !nested && !softwareGpu;
	const overlayClassName = cn(
		nested
			? NESTED_OVERLAY_CLASSNAME
			: appStack
				? softwareGpu
					? APP_OVERLAY_CLASSNAME_SOFTWARE
					: APP_OVERLAY_CLASSNAME_GPU
				: softwareGpu
					? OVERLAY_CLASSNAME_SOFTWARE
					: OVERLAY_CLASSNAME_GPU,
		aboveAppModal && "z-[255]",
	);

	const contentClassName = cn(
		nested
			? MOVIE_DETAIL_NESTED_DRAWER_CONTENT_CLASSNAME
			: appStack
				? APP_DETAIL_DRAWER_CONTENT_CLASSNAME
				: MOVIE_DETAIL_DRAWER_CONTENT_CLASSNAME,
		aboveAppModal && "z-[255]",
	);

	const dismissOnNavigate = useCallback(() => {
		onOpenChange(false);
	}, [onOpenChange]);
	// Poster / profile taps inside the sheet navigate via Next `<Link>` — close on route change.
	useDismissSheetOnRouteChange(dismissOnRouteChange && open, dismissOnNavigate);

	return (
		<Drawer.Root
			open={open}
			onOpenChange={onOpenChange}
			handleOnly
			shouldScaleBackground={shouldScaleBackground}
			nested={nested}
		>
			{trigger ? <Drawer.Trigger asChild>{trigger}</Drawer.Trigger> : null}
			<Drawer.Portal>
				{showProgressiveBackdrop ? (
					<SheetProgressiveBackdrop
						open={open}
						className={aboveAppModal ? "z-[255]" : appStack ? "z-[60]" : "z-50"}
					/>
				) : null}
				{houseLights ? (
					<HouseLights
						open={open}
						className={aboveAppModal ? "z-[255]" : appStack ? "z-[60]" : "z-50"}
					/>
				) : null}
				<Drawer.Overlay className={overlayClassName} />
				<Drawer.Content
					data-still-detail-drawer=""
					data-house-lights={
						houseLights ? (open ? "open" : "closed") : undefined
					}
					className={contentClassName}
				>
					{houseLights ? (
						<div
							aria-hidden
							data-state={open ? "open" : "closed"}
							className="house-lights-sheet"
						/>
					) : null}
					<DetailVaulDrawerHandleRow
						handleLeading={handleLeading}
						handleTrailing={handleTrailing}
					/>
					<Drawer.Title className="sr-only">{title}</Drawer.Title>
					{description ? (
						<Drawer.Description className="sr-only">
							{description}
						</Drawer.Description>
					) : null}
					<div className={MOVIE_DETAIL_DRAWER_BODY_CLASSNAME}>{children}</div>
					<Drawer.Close className="sr-only">Close sheet</Drawer.Close>
				</Drawer.Content>
			</Drawer.Portal>
		</Drawer.Root>
	);
}

/** Nested filmography on top of cast & crew — must live inside parent `Drawer.Content`. */
export function DetailVaulNestedSheet({
	open,
	onOpenChange,
	title,
	description,
	handleLeading,
	handleTrailing,
	children,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description?: string;
	handleLeading?: ReactNode;
	handleTrailing?: ReactNode;
	children: ReactNode;
}) {
	const reduceMotion = useReducedMotion();
	const dismissOnNavigate = useCallback(() => {
		onOpenChange(false);
	}, [onOpenChange]);
	// Nested filmography links also navigate away — dismiss before the parent page swaps.
	useDismissSheetOnRouteChange(open, dismissOnNavigate);
	useDrawerStackParentDepth(open && !reduceMotion);

	return (
		<Drawer.NestedRoot
			open={open}
			onOpenChange={onOpenChange}
			handleOnly
			shouldScaleBackground={false}
		>
			<Drawer.Portal>
				<Drawer.Overlay className={NESTED_OVERLAY_CLASSNAME} />
				<Drawer.Content
					data-still-detail-drawer=""
					className={MOVIE_DETAIL_NESTED_DRAWER_CONTENT_CLASSNAME}
				>
					<DetailVaulDrawerHandleRow
						handleLeading={handleLeading}
						handleTrailing={handleTrailing}
					/>
					<Drawer.Title className="sr-only">{title}</Drawer.Title>
					{description ? (
						<Drawer.Description className="sr-only">
							{description}
						</Drawer.Description>
					) : null}
					<div className={MOVIE_DETAIL_DRAWER_BODY_CLASSNAME}>{children}</div>
					<Drawer.Close className="sr-only">Close sheet</Drawer.Close>
				</Drawer.Content>
			</Drawer.Portal>
		</Drawer.NestedRoot>
	);
}
