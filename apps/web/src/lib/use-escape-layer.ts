"use client";

import { useEffect, useRef } from "react";

/**
 * Escape closes only this layer while it is open. Dialogs and drawers listen on
 * the window and document, so this has to hear the key before they do, or one
 * Escape would also close the composer and lose what was written.
 */
export function useEscapeLayer(active: boolean, onEscape: () => void) {
	const onEscapeRef = useRef(onEscape);
	onEscapeRef.current = onEscape;

	useEffect(() => {
		if (!active) return;
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || event.isComposing) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			onEscapeRef.current();
		};
		window.addEventListener("keydown", handleKeyDown, true);
		return () => window.removeEventListener("keydown", handleKeyDown, true);
	}, [active]);
}
