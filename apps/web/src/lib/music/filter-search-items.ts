import type { MusicSearchItem } from "./use-music-search";

/** Typing inside a genre or label looks through the albums already found. */
export function filterItems(
	items: readonly MusicSearchItem[],
	text: string,
): MusicSearchItem[] {
	const words = text.toLowerCase().split(/\s+/).filter(Boolean);
	return items.filter(({ title, line }) => {
		const name = `${title} ${line ?? ""}`.toLowerCase();
		return words.every((word) => name.includes(word));
	});
}
