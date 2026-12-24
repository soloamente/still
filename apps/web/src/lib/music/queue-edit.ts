/** Without the item at `at`. */
export const withoutAt = <T>(items: readonly T[], at: number): T[] =>
	items.toSpliced(at, 1);

export const withAt = <T>(items: readonly T[], at: number, item: T): T[] =>
	items.toSpliced(at, 0, item);

/** The song that plays can only go when another one can take over. */
export const canRemoveAt = (length: number, index: number, at: number) =>
	at > index ? at < length : at === index && index + 1 < length;

/**
 * Where a removed song goes back to: its old place, or right after the song
 * that plays now when that place has already gone by.
 */
export const returnPlace = (at: number, index: number, length: number) =>
	Math.min(Math.max(at, index + 1), length);

export type DockSize = "closed" | "small" | "full";
/** How far the player is pushed down at each size, in pixels. */
export type DockStops = Record<DockSize, number>;

/** How long a flick keeps going, in seconds. */
const FLICK_S = 0.18;

/** The size a drag ends at: the nearest one to where the flick would land. */
export function dockSizeAfterDrag(
	y: number,
	velocity: number,
	stops: DockStops,
): DockSize {
	const landing = y + velocity * FLICK_S;
	const sizes: DockSize[] = ["closed", "small", "full"];
	return sizes.reduce((best, size) =>
		Math.abs(stops[size] - landing) < Math.abs(stops[best] - landing)
			? size
			: best,
	);
}
