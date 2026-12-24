import { useSyncExternalStore } from "react";

/**
 * Where hand-made modals portal to. Normally `document.body`; while the
 * Settings dialog is open, an element inside it. That dialog is in the
 * browser's top layer and makes the rest of the page inert, so anything left
 * in `body` would open underneath it.
 */
let root: HTMLElement | null = null;
const listeners = new Set<() => void>();

export function setOverlayRoot(element: HTMLElement | null): void {
	if (root === element) return;
	root = element;
	for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

/** `null` only on the server. */
export function useOverlayRoot(): HTMLElement | null {
	return useSyncExternalStore(
		subscribe,
		() => root ?? document.body,
		() => null,
	);
}

/** Whether a modal or its picker is open above the dialog that owns the root. */
export function overlayRootIsBusy(): boolean {
	return Boolean(
		root?.querySelector('[aria-modal="true"], [data-slot="popover-content"]'),
	);
}
