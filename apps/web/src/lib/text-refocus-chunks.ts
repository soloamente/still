/** Scripts written without spaces between words (Chinese, Japanese, Thai, Lao, Khmer). */
const UNSPACED =
	"\\u0e00-\\u0eff\\u1780-\\u17ff\\u3040-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff";

/** A word with its trailing space, a short run of an unspaced script, or bare space. */
const PIECE = new RegExp(
	`(?:[${UNSPACED}]{1,4}\\p{M}*|[^\\s${UNSPACED}]+)\\s*|\\s+`,
	"gu",
);

/**
 * Splits copy into the pieces that move together in the refocus effect.
 * Joining the pieces always gives the input back, so line breaks never change.
 */
export function splitRefocusPieces(text: string): string[] {
	return text.match(PIECE) ?? [];
}

/** Joins neighbours so `pieces` becomes groups of at most `size`. */
export function groupRefocusPieces(pieces: string[], size: number): string[] {
	const step = Math.max(1, Math.floor(size));
	const groups: string[] = [];
	for (let index = 0; index < pieces.length; index += step) {
		groups.push(pieces.slice(index, index + step).join(""));
	}
	return groups;
}
