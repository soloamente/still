import { isSameAlbum } from "./music-map";

/** Words people type between a title and its artists. */
const JOINING = new Set("by and with feat ft featuring from x".split(" "));

/** For comparing: no accents, signs or capitals. Guests and versions stay. */
export function plainText(value: string): string {
	return value
		.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.replace(/['’‘`]/g, "")
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim();
}

function withoutJoining(words: readonly string[]): string[] {
	const kept = words.filter((word) => !JOINING.has(word));
	return kept.length > 0 ? kept : [...words];
}

export const searchWords = (query: string): string[] =>
	withoutJoining(plainText(query).split(" ").filter(Boolean));

/** The typed words as MusicBrainz wants them: all needed, the last one begun. */
export function luceneWords(query: string): string {
	const words = withoutJoining(
		query
			.toLowerCase()
			.split(/[^\p{L}\p{N}\p{M}]+/u)
			.filter(Boolean),
	);
	return words
		.map((word, index) =>
			index === words.length - 1 && word.length > 2
				? `(${word} OR ${word}*)`
				: word,
		)
		.join(" AND ");
}

export function holdsWords(
	words: readonly string[],
	...parts: (string | null | undefined)[]
): boolean {
	const text = plainText(parts.filter(Boolean).join(" "));
	return words.every((word) => text.includes(word));
}

/** How many letters differ, for short words. */
function distance(a: string, b: string): number {
	let row = Array.from({ length: b.length + 1 }, (_, index) => index);
	for (let i = 1; i <= a.length; i += 1) {
		const next = [i];
		for (let j = 1; j <= b.length; j += 1) {
			next.push(
				Math.min(
					(row[j] ?? 0) + 1,
					(next[j - 1] ?? 0) + 1,
					(row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
				),
			);
		}
		row = next;
	}
	return row[b.length] ?? 0;
}

/** Like `holdsWords`, but a letter may be wrong: "kendric lamarr". */
function nearlyHoldsWords(
	words: readonly string[],
	parts: readonly (string | null | undefined)[],
): boolean {
	const text = plainText(parts.filter(Boolean).join(" ")).split(" ");
	return words.every((word) =>
		text.some(
			(other) =>
				other.startsWith(word) ||
				(word.length > 3 && distance(word, other) <= (word.length > 7 ? 2 : 1)),
		),
	);
}

/** What holds every typed word, or else what nearly does. */
export function keepMatching<T>(
	entries: readonly T[],
	query: string,
	partsOf: (entry: T) => readonly (string | null | undefined)[],
): T[] {
	const words = searchWords(query);
	const exact = entries.filter((entry) => holdsWords(words, ...partsOf(entry)));
	return exact.length > 0
		? exact
		: entries.filter((entry) => nearlyHoldsWords(words, partsOf(entry)));
}

/** "gone by hakushi hasegawa and kid fresino" names its artist. */
export function typedArtist(query: string): string | null {
	const after = query.match(/\sby\s+(.+)$/i)?.[1];
	return after?.split(/\s*(?:,|&|\band\b|\bfeat\b|\bft\b)\s*/i)[0] || null;
}

/** The title without its guests, which services add and catalogues leave out. */
export const withoutGuests = (title: string): string =>
	title.replace(/\s*[([]?\b(feat|ft)\b\..*$/i, "").trim();

const VERSION_WORDS =
	/\b(remix|live|acoustic|instrumental|demo|karaoke|sped up|slowed|a cappella|acapella)\b/g;

export const versionOf = (title: string): string =>
	[...new Set(title.toLowerCase().match(VERSION_WORDS) ?? [])].sort().join();

type Named = { title: string; artistName: string };

/** The same recording. A remix or a live take is another song. */
export function isSameSong(a: Named, b: Named): boolean {
	return versionOf(a.title) === versionOf(b.title) && isSameAlbum(a, b);
}
