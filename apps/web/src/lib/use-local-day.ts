"use client";

import { useSyncExternalStore } from "react";

function localDay(): string {
	const now = new Date();
	const month = String(now.getMonth() + 1).padStart(2, "0");
	const day = String(now.getDate()).padStart(2, "0");
	return `${now.getFullYear()}-${month}-${day}`;
}

/** The server has no local calendar, so the first paint uses the UTC day. */
function utcDay(): string {
	return new Date().toISOString().slice(0, 10);
}

/** A page left open overnight catches up when someone comes back to it. */
function subscribe(onChange: () => void): () => void {
	document.addEventListener("visibilitychange", onChange);
	window.addEventListener("focus", onChange);
	return () => {
		document.removeEventListener("visibilitychange", onChange);
		window.removeEventListener("focus", onChange);
	};
}

/** Today in the viewer's own calendar, as `YYYY-MM-DD`. */
export function useLocalDay(): string {
	return useSyncExternalStore(subscribe, localDay, utcDay);
}
