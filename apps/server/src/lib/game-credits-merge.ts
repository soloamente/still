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
		used.add(key);
		cast.push({
			character: entry.name,
			characterImageUrl: entry.imageUrl,
			actor: null,
		});
	}
	return { cast, crew: wikidata.crew };
}
