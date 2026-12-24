"use client";

import {
	Component,
	type ReactNode,
	useCallback,
	useEffect,
	useState,
} from "react";

import { WhatsNewDialog } from "@/components/app/whats-new-dialog";
import { isWatchRegionPromptActive } from "@/lib/first-run-prompt-keys";
import { getActiveWhatsNewRelease } from "@/lib/whats-new-releases";
import {
	markWhatsNewSeen,
	shouldShowWhatsNewRelease,
} from "@/lib/whats-new-seen";

const OPEN_DELAY_MS = 2_500;
const REGION_PROMPT_POLL_MS = 300;
/** Never block What's New forever if the region modal fails to unmount. */
const REGION_PROMPT_MAX_WAIT_MS = 45_000;
/** Consecutive idle callbacks required before the intro starts. */
const IDLE_STREAK_REQUIRED = 2;
/** Cap per idle wait so a busy page still gets the dialog eventually. */
const IDLE_TIMEOUT_MS = 4_000;

/**
 * Resolve once the document has loaded and the main thread has gone idle twice in
 * a row. The card stack's springs run on the main thread, so starting them while
 * hydration or data work is still running freezes the intro mid-flight.
 */
function whenMainThreadSettled(onSettled: () => void): () => void {
	let cancelled = false;
	let idleId: number | undefined;
	let timeoutId: number | undefined;
	let streak = 0;

	const requestIdle = (cb: (deadline: { didTimeout: boolean }) => void) => {
		if (typeof window.requestIdleCallback === "function") {
			idleId = window.requestIdleCallback(cb, { timeout: IDLE_TIMEOUT_MS });
		} else {
			timeoutId = window.setTimeout(() => cb({ didTimeout: false }), 200);
		}
	};

	const onIdle = (deadline: { didTimeout: boolean }) => {
		if (cancelled) return;
		streak = deadline.didTimeout ? 0 : streak + 1;
		if (streak >= IDLE_STREAK_REQUIRED || deadline.didTimeout) {
			// Start on a fresh frame so the first animation frame is not janked.
			window.requestAnimationFrame(() => {
				if (!cancelled) onSettled();
			});
			return;
		}
		requestIdle(onIdle);
	};

	const start = () => {
		if (!cancelled) requestIdle(onIdle);
	};

	if (document.readyState === "complete") start();
	else window.addEventListener("load", start, { once: true });

	return () => {
		cancelled = true;
		window.removeEventListener("load", start);
		if (idleId !== undefined) window.cancelIdleCallback?.(idleId);
		if (timeoutId !== undefined) window.clearTimeout(timeoutId);
	};
}

/**
 * Isolates carousel render failures — a bad slide must not take down the app shell.
 */
class WhatsNewErrorBoundary extends Component<
	{ children: ReactNode; onFailed: () => void },
	{ failed: boolean }
> {
	override state = { failed: false };

	static getDerivedStateFromError(): { failed: boolean } {
		return { failed: true };
	}

	override componentDidCatch(error: Error): void {
		console.error("[whats-new] render failed", error);
		this.props.onFailed();
	}

	override render(): ReactNode {
		if (this.state.failed) return null;
		return this.props.children;
	}
}

/** True while What's New still needs to show for this patron. */
export function isWhatsNewBlocking(userId: string): boolean {
	const release = getActiveWhatsNewRelease();
	if (!release) return false;
	return shouldShowWhatsNewRelease(userId, release.id);
}

/** Shows the release carousel once per patron after they enter the authenticated app. */
export function WhatsNewDialogRoot({ userId }: { userId: string }) {
	const release = getActiveWhatsNewRelease();
	const [open, setOpen] = useState(false);

	const dismiss = useCallback(() => {
		if (release) markWhatsNewSeen(userId, release.id);
		setOpen(false);
	}, [release, userId]);

	const dismissFromBoundary = useCallback(() => {
		if (release) markWhatsNewSeen(userId, release.id);
		setOpen(false);
	}, [release, userId]);

	useEffect(() => {
		if (!release) return;
		if (!shouldShowWhatsNewRelease(userId, release.id)) return;

		let cancelled = false;
		const startedAt = Date.now();
		let pollId: number | undefined;
		let cancelSettle: (() => void) | undefined;

		// Defer past first-run modals (watch region) and home shell hydration.
		const tryOpen = () => {
			if (cancelled) return;
			const regionBlocking =
				isWatchRegionPromptActive() &&
				Date.now() - startedAt < REGION_PROMPT_MAX_WAIT_MS;
			if (regionBlocking) {
				pollId = window.setTimeout(tryOpen, REGION_PROMPT_POLL_MS);
				return;
			}
			cancelSettle = whenMainThreadSettled(() => {
				if (!cancelled) setOpen(true);
			});
		};

		const timeoutId = window.setTimeout(tryOpen, OPEN_DELAY_MS);

		return () => {
			cancelled = true;
			window.clearTimeout(timeoutId);
			if (pollId !== undefined) window.clearTimeout(pollId);
			cancelSettle?.();
		};
	}, [release, userId]);

	if (!release) return null;

	return (
		<WhatsNewErrorBoundary onFailed={dismissFromBoundary}>
			<WhatsNewDialog open={open} release={release} onDismiss={dismiss} />
		</WhatsNewErrorBoundary>
	);
}
