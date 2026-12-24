import type { CSSProperties } from "react";

/** Brightest a card's lower half may get, so white text stays easy to read. */
const MAX_LUMA = 44;

/**
 * Darken a colour sampled from the art until white text reads on it, keeping
 * its hue. Returns `null` for anything that is not `rgb(r, g, b)`.
 */
export function heroCardTone(rgb: string | null | undefined): string | null {
	const match = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(rgb?.trim() ?? "");
	if (!match) return null;
	const [r, g, b] = match.slice(1).map(Number) as [number, number, number];
	const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
	const scale = luma > MAX_LUMA ? MAX_LUMA / luma : 1;
	const [red, green, blue] = [r, g, b].map((channel) =>
		Math.round(channel * scale),
	);
	return `rgb(${red}, ${green}, ${blue})`;
}

/** Hands the colour to `suggestion-cards.css`, which has a neutral default. */
export function suggestionToneStyle(
	tone: string | null,
): CSSProperties | undefined {
	return tone ? ({ "--tone": tone } as CSSProperties) : undefined;
}
