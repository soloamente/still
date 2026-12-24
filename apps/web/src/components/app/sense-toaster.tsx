"use client";

import { type ToastData, ToastRegion } from "@ui-sdk/react/toast";
import {
	type CSSProperties,
	type MouseEvent,
	useEffect,
	useState,
	useSyncExternalStore,
} from "react";

import { SenseToast } from "@/components/app/sense-toast";
import { createFrontToastClock } from "@/lib/front-toast-clock";
import { senseToaster, toastData, undoNewestToast } from "@/lib/toast";

import "./sense-toaster.css";

const EDITABLE_SELECTOR =
	"input, textarea, select, [contenteditable]:not([contenteditable='false'])";
const NO_TOASTS: readonly ToastData<string>[] = [];
/** Space between the stack and whatever it has to clear. */
const LIFT_GAP_PX = 14;

function useSenseToasts(): readonly ToastData<string>[] {
	return useSyncExternalStore(
		senseToaster.subscribe,
		senseToaster.toasts,
		() => NO_TOASTS,
	);
}

/** Whether the page is visible and its window focused. */
function useIsAttended(): boolean {
	const [isAttended, setIsAttended] = useState(true);
	useEffect(() => {
		const read = () =>
			setIsAttended(
				document.visibilityState === "visible" && document.hasFocus(),
			);
		read();
		window.addEventListener("focus", read);
		window.addEventListener("blur", read);
		document.addEventListener("visibilitychange", read);
		return () => {
			window.removeEventListener("focus", read);
			window.removeEventListener("blur", read);
			document.removeEventListener("visibilitychange", read);
		};
	}, []);
	return isAttended;
}

/** Runs the front toast's countdown; `running` is false while someone is reading. */
function useFrontToastClock(
	toasts: readonly ToastData<string>[],
	running: boolean,
): void {
	const [clock] = useState(() =>
		createFrontToastClock((id) => senseToaster.dismiss(id)),
	);
	useEffect(() => {
		clock.sync(
			toasts.map((item) => ({
				id: item.id,
				version: item.version,
				duration: toastData(item).duration,
			})),
			running,
		);
	}, [clock, toasts, running]);
	useEffect(() => clock.destroy, [clock]);
}

/** Ctrl+Z / ⌘Z undoes the newest toast that offers it, except while typing. */
function useUndoShortcut(): void {
	useEffect(() => {
		function onKeyDown(event: KeyboardEvent): void {
			const isUndo =
				(event.metaKey || event.ctrlKey) &&
				!event.shiftKey &&
				!event.altKey &&
				event.key.toLowerCase() === "z";
			if (!isUndo || event.defaultPrevented) return;
			const target = event.target instanceof Element ? event.target : null;
			if (target?.closest(EDITABLE_SELECTOR)) return;
			if (undoNewestToast()) event.preventDefault();
		}
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	}, []);
}

/** The region marks itself expanded on hover and focus, which is when people read. */
function useIsFannedOut(region: HTMLElement | null): boolean {
	const [isFannedOut, setIsFannedOut] = useState(false);
	useEffect(() => {
		if (!region) return;
		const read = () => setIsFannedOut(region.hasAttribute("data-expanded"));
		read();
		const observer = new MutationObserver(read);
		observer.observe(region, { attributeFilter: ["data-expanded"] });
		return () => observer.disconnect();
	}, [region]);
	return isFannedOut;
}

/** Bars slide in: measure again once they stand still. */
const BAR_SETTLE_MS = 300;

/** How far the stack must rise to clear `[data-toast-avoid]` bars under it. */
function measureLift(region: HTMLElement): number {
	const { left, right } = region.getBoundingClientRect();
	const tops = [...document.querySelectorAll("[data-toast-avoid]")]
		.map((bar) => bar.getBoundingClientRect())
		.filter(
			(bar) =>
				bar.height > 0 &&
				bar.left < right &&
				bar.right > left &&
				bar.top > window.innerHeight / 2 &&
				bar.top < window.innerHeight,
		)
		.map((bar) => window.innerHeight - bar.top + LIFT_GAP_PX);
	return Math.max(0, ...tops);
}

function useLift(region: HTMLElement | null, hasToasts: boolean): number {
	const [lift, setLift] = useState(0);
	useEffect(() => {
		if (!region || !hasToasts) return;
		const read = () => setLift(measureLift(region));
		let settled: ReturnType<typeof setTimeout> | undefined;
		// A bar can arrive after its toast, like the music player.
		const observer = new MutationObserver((changes) => {
			const isBar = (node: Node) =>
				node instanceof HTMLElement &&
				(node.matches("[data-toast-avoid]") ||
					node.querySelector("[data-toast-avoid]") !== null);
			const hasNewBar = changes.some(({ addedNodes, removedNodes }) =>
				[...addedNodes, ...removedNodes].some(isBar),
			);
			if (!hasNewBar) return;
			read();
			clearTimeout(settled);
			settled = setTimeout(read, BAR_SETTLE_MS);
		});
		read();
		observer.observe(document.body, { childList: true, subtree: true });
		window.addEventListener("resize", read);
		return () => {
			observer.disconnect();
			clearTimeout(settled);
			window.removeEventListener("resize", read);
		};
	}, [region, hasToasts]);
	return lift;
}

/** Touch has no hover: a tap opens the stack, a tap elsewhere closes it. */
function useTapToOpen(region: HTMLElement | null, hasToasts: boolean) {
	const [isOpen, setIsOpen] = useState(false);
	useEffect(() => {
		if (!isOpen) return;
		const close = (event: Event) => {
			if (!region?.contains(event.target as Node)) setIsOpen(false);
		};
		document.addEventListener("pointerdown", close, true);
		return () => document.removeEventListener("pointerdown", close, true);
	}, [isOpen, region]);
	useEffect(() => {
		if (!hasToasts) setIsOpen(false);
	}, [hasToasts]);

	const onClick = (event: MouseEvent) => {
		const { pointerType } = event.nativeEvent as globalThis.PointerEvent;
		if (pointerType === "touch") setIsOpen(true);
	};
	return { isOpen, onClick };
}

/** Sense's one notification stack. Mounted once, in `providers.tsx`. */
export function SenseToaster() {
	const toasts = useSenseToasts();
	const hasToasts = toasts.length > 0;
	const [region, setRegion] = useState<HTMLElement | null>(null);
	const isAttended = useIsAttended();
	const isFannedOut = useIsFannedOut(region);
	const lift = useLift(region, hasToasts);
	const tap = useTapToOpen(region, hasToasts);
	const isRunning = isAttended && !isFannedOut;

	useUndoShortcut();
	useFrontToastClock(toasts, isRunning);

	return (
		<ToastRegion
			ref={setRegion}
			toaster={senseToaster}
			align="center"
			aria-label="Notifications"
			className="sense-toaster"
			expanded={tap.isOpen}
			onClick={tap.onClick}
			// Pressing a toast is not "outside" to a dialog open underneath it.
			onPointerDown={(event) => event.stopPropagation()}
			style={{ "--toast-lift": `${lift}px` } as CSSProperties}
		>
			{(item) => (
				<SenseToast
					item={item as ToastData<string>}
					isCounting={isRunning && item.id === toasts[0]?.id}
					isFront={item.id === toasts[0]?.id}
				/>
			)}
		</ToastRegion>
	);
}
