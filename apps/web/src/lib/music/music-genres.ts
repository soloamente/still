/** The filter's families; the server sorts MusicBrainz tags into the same ones. */
export const MUSIC_GENRES = [
	{ id: "all", label: "All genres" },
	{ id: "rock", label: "Rock" },
	{ id: "pop", label: "Pop" },
	{ id: "hiphop", label: "Hip-hop" },
	{ id: "electronic", label: "Electronic" },
	{ id: "rnb", label: "R&B and soul" },
	{ id: "metal", label: "Metal" },
	{ id: "jazz", label: "Jazz" },
	{ id: "folk", label: "Folk and country" },
	{ id: "classical", label: "Classical" },
	{ id: "latin", label: "Latin" },
] as const;

export type MusicGenre = (typeof MUSIC_GENRES)[number]["id"];

export function parseMusicGenre(raw: string | null): MusicGenre {
	return MUSIC_GENRES.find(({ id }) => id === raw)?.id ?? "all";
}
