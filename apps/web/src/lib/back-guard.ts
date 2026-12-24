type BackGuard = (event: PopStateEvent) => void;

let guard: BackGuard | null = null;

// Chromium runs `popstate` listeners in the order they were added, whatever
// their `capture`. Loading this from the root providers puts it ahead of the
// Next router, which adds its own once the app has mounted.
if (typeof window !== "undefined") {
	window.addEventListener("popstate", (event) => guard?.(event));
}

/** Hears Back before the router does. One at a time; returns a remover. */
export function setBackGuard(next: BackGuard): () => void {
	guard = next;
	return () => {
		if (guard === next) guard = null;
	};
}
