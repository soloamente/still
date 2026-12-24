/** Genre pills on `/music`. The catalogue has hundreds of genre names. */
export const MUSIC_GENRE_FAMILIES = [
	"rock",
	"pop",
	"hiphop",
	"electronic",
	"rnb",
	"metal",
	"jazz",
	"folk",
	"classical",
	"latin",
] as const;

export type MusicGenreFamily = (typeof MUSIC_GENRE_FAMILIES)[number];

const PATTERNS: Record<MusicGenreFamily, RegExp> = {
	rock: /rock|punk|grunge|shoegaze|indie|new wave|britpop|emo\b/,
	pop: /pop/,
	hiphop: /hip.?hop|\brap\b|trap|drill|grime|boom bap/,
	electronic:
		/electro|house|techno|trance|ambient|dubstep|drum and bass|\bidm\b|synth|downtempo|dance|edm|garage house|trip hop/,
	rnb: /r&b|rnb|soul|funk|motown|disco/,
	metal: /metal|djent|grindcore/,
	jazz: /jazz|bebop|swing|bossa|blues/,
	folk: /folk|country|americana|bluegrass|singer.songwriter/,
	classical:
		/classical|orchestra|opera|baroque|symphon|chamber|soundtrack|film score/,
	latin:
		/latin|reggaeton|salsa|bachata|cumbia|corrido|samba|mpb|regional mexican/,
};

export function parseGenreFamily(raw: unknown): MusicGenreFamily | null {
	return MUSIC_GENRE_FAMILIES.find((family) => family === raw) ?? null;
}

export function isInGenreFamily(
	genres: readonly string[],
	family: MusicGenreFamily,
): boolean {
	// Top three only: nearly every record carries a stray "rock" further down.
	return genres.slice(0, 3).some((genre) => PATTERNS[family].test(genre));
}
