/**
 * "Saved to library" flight — a save (watchlist, wishlist…) announces itself here, and the
 * header Saved shortcut (`HeaderSavedButton`) flies the poster into its button and morphs
 * into a **Saved** pill. Call sites never hold a ref to the header: the flight starts from
 * the patron's last tap point, captured once globally.
 */

export type SavedFlightPoint = { x: number; y: number };

export type SavedFlight = {
	/** Poster / cover image that flies into the header button. `null` = pill morph only. */
	imageUrl: string | null;
	/** Viewport point the poster grows out of. */
	origin: SavedFlightPoint;
};

type SavedFlightListener = (flight: SavedFlight) => void;

const listeners = new Set<SavedFlightListener>();
let lastPointer: SavedFlightPoint | null = null;
let pointerTrackingInstalled = false;

function rememberPointer(event: PointerEvent): void {
	lastPointer = { x: event.clientX, y: event.clientY };
}

function installPointerTracking(): void {
	if (pointerTrackingInstalled || typeof window === "undefined") return;
	pointerTrackingInstalled = true;
	// Capture phase: menus and radial toolkits may stop propagation of the tap that saves.
	// `pointerup` too — `RadialToolkit` confirms on release, away from where the press began.
	const options = { capture: true, passive: true } as const;
	window.addEventListener("pointerdown", rememberPointer, options);
	window.addEventListener("pointerup", rememberPointer, options);
}

function viewportCentre(): SavedFlightPoint {
	return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

/** The header button subscribes; returns an unsubscribe. */
export function subscribeSavedFlight(
	listener: SavedFlightListener,
): () => void {
	installPointerTracking();
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

/**
 * Announce a successful save. Call it **after** the API confirms the add (never on remove),
 * so a failed save never celebrates.
 */
export function announceSavedFlight(input: {
	imageUrl?: string | null;
	origin?: SavedFlightPoint;
}): void {
	if (typeof window === "undefined" || listeners.size === 0) return;
	const flight: SavedFlight = {
		imageUrl: input.imageUrl ?? null,
		origin: input.origin ?? lastPointer ?? viewportCentre(),
	};
	for (const listener of listeners) listener(flight);
}
