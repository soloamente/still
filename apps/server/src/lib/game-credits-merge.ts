import type {
	GameCreditPerson,
	GameCrewEntry,
	WikidataCredits,
} from "./game-wikidata-credits";

export const IGDB_CHARACTER_FIELDS = "name,mug_shot.image_id";

export type IgdbCharacterRow = {
	name?: string | null;
	mug_shot?: { image_id?: string | null } | null;
};
export type IgdbCharacter = { name: string; imageUrl: string | null };

/** Mirrored in web `game-media-credits-client.ts`. */
export type GameCastEntry = {
	character: string;
	characterImageUrl: string | null;
	actor: GameCreditPerson | null;
};
export type GameCredits = { cast: GameCastEntry[]; crew: GameCrewEntry[] };

const IGDB_IMAGE_ID = /^[a-z0-9]+$/i;

export function mapIgdbCharacters(
	rows: readonly IgdbCharacterRow[],
): IgdbCharacter[] {
	const out: IgdbCharacter[] = [];
	for (const row of rows) {
		const name = row.name?.trim();
		if (!name) continue;
		const imageId = row.mug_shot?.image_id?.trim();
		out.push({
			name,
			imageUrl:
				imageId && IGDB_IMAGE_ID.test(imageId)
					? `https://images.igdb.com/igdb/image/upload/t_cover_big/${imageId}.jpg`
					: null,
		});
	}
	return out;
}

function nameKey(name: string): string {
	return name
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase()
		.trim();
}

const MISSPELLING_MIN_LENGTH = 8;
const LOOSE_MATCH_MIN_LENGTH = 12;

function editDistance(a: string, b: string): number {
	let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i += 1) {
		const row = [i];
		for (let j = 1; j <= b.length; j += 1) {
			const swap = a[i - 1] === b[j - 1] ? 0 : 1;
			row.push(
				Math.min(
					(previous[j] ?? 0) + 1,
					(row[j - 1] ?? 0) + 1,
					(previous[j - 1] ?? 0) + swap,
				),
			);
		}
		previous = row;
	}
	return previous[b.length] ?? 0;
}

/**
 * IGDB holds the same character under several spellings ("Emhyr Var Emreis",
 * "Emhyr Var Empris"). Only long names with the same first and last letter
 * count, and never numbered ones ("Soldier 1", "Soldier 2").
 */
function isMisspellingOf(a: string, b: string): boolean {
	const shortest = Math.min(a.length, b.length);
	if (shortest < MISSPELLING_MIN_LENGTH || /\d/.test(a + b)) return false;
	if (a[0] !== b[0] || a.at(-1) !== b.at(-1)) return false;
	const allowed = shortest >= LOOSE_MATCH_MIN_LENGTH ? 2 : 1;
	if (Math.abs(a.length - b.length) > allowed) return false;
	return editDistance(a, b) <= allowed;
}

/** Wikidata order first (they have actors), then IGDB characters Wikidata did not mention. */
export function mergeGameCredits(
	wikidata: WikidataCredits,
	igdb: IgdbCharacter[],
): GameCredits {
	const igdbByKey = new Map(igdb.map((entry) => [nameKey(entry.name), entry]));
	const used = new Set<string>();
	const cast: GameCastEntry[] = wikidata.cast.map((entry) => {
		const key = nameKey(entry.character);
		used.add(key);
		return {
			character: entry.character,
			characterImageUrl: igdbByKey.get(key)?.imageUrl ?? null,
			actor: entry.actor,
		};
	});
	// IGDB lists minor characters first; lead with those that have a portrait.
	const igdbWithArtFirst = [...igdb].sort(
		(a, b) => Number(b.imageUrl != null) - Number(a.imageUrl != null),
	);
	for (const entry of igdbWithArtFirst) {
		const key = nameKey(entry.name);
		if (used.has(key)) continue;
		// A spelling variant with its own art still earns a card.
		if (
			!entry.imageUrl &&
			[...used].some((known) => isMisspellingOf(key, known))
		) {
			continue;
		}
		used.add(key);
		cast.push({
			character: entry.name,
			characterImageUrl: entry.imageUrl,
			actor: null,
		});
	}
	return { cast, crew: wikidata.crew };
}
