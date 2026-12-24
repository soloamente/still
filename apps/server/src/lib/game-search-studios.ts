import { game } from "@still/db";
import { ilike, or, type SQL, sql } from "drizzle-orm";

/**
 * Studios on the Games search rail.
 * `id` is the IGDB company that is actually credited on games
 * (publisher or developer), so the logo filters that company's titles.
 * `domain` is only the Logo.dev mark. `match` is the local-table fallback
 * when IGDB is down — the live filter uses `id`.
 */
export type GameSearchStudio = {
	id: number;
	name: string;
	domain: string;
	match: readonly string[];
};

export const GAME_SEARCH_STUDIOS: readonly GameSearchStudio[] = [
	{ id: 70, name: "Nintendo", domain: "nintendo.com", match: ["Nintendo"] },
	{
		id: 10100,
		name: "PlayStation",
		domain: "playstation.com",
		match: ["Sony Interactive Entertainment", "PlayStation"],
	},
	{
		id: 17966,
		name: "Xbox",
		domain: "xbox.com",
		match: ["Xbox Game Studios"],
	},
	{
		id: 29,
		name: "Rockstar",
		domain: "rockstargames.com",
		match: ["Rockstar"],
	},
	{
		id: 104,
		name: "Ubisoft",
		domain: "ubisoft.com",
		match: ["Ubisoft"],
	},
	{
		id: 1,
		name: "Electronic Arts",
		domain: "ea.com",
		match: ["Electronic Arts"],
	},
	{
		id: 66,
		name: "Activision",
		domain: "activision.com",
		match: ["Activision"],
	},
	{
		id: 51,
		name: "Blizzard",
		domain: "blizzard.com",
		match: ["Blizzard"],
	},
	{
		id: 16565,
		name: "Bethesda",
		domain: "bethesda.net",
		match: ["Bethesda"],
	},
	{ id: 37, name: "Capcom", domain: "capcom.com", match: ["Capcom"] },
	{ id: 112, name: "Sega", domain: "sega.com", match: ["Sega"] },
	{
		id: 26,
		name: "Square Enix",
		domain: "square-enix.com",
		match: ["Square Enix"],
	},
	{
		id: 248,
		name: "Bandai Namco",
		domain: "bandainamcoent.com",
		match: ["Bandai Namco"],
	},
	{ id: 56, name: "Valve", domain: "valvesoftware.com", match: ["Valve"] },
	{
		id: 17463,
		name: "Epic Games",
		domain: "epicgames.com",
		match: ["Epic Games"],
	},
	{ id: 8, name: "2K", domain: "2k.com", match: ["2K"] },
	{
		id: 4291,
		name: "CD Projekt",
		domain: "cdprojekt.com",
		match: ["CD Projekt"],
	},
	{
		id: 1012,
		name: "FromSoftware",
		domain: "fromsoftware.jp",
		match: ["FromSoftware"],
	},
	{
		id: 401,
		name: "Naughty Dog",
		domain: "naughtydog.com",
		match: ["Naughty Dog"],
	},
	{
		id: 834,
		name: "Insomniac",
		domain: "insomniacgames.com",
		match: ["Insomniac"],
	},
	{ id: 129, name: "Konami", domain: "konami.com", match: ["Konami"] },
	{
		id: 510,
		name: "Larian",
		domain: "larian.com",
		match: ["Larian"],
	},
	{
		id: 634,
		name: "Devolver",
		domain: "devolverdigital.com",
		match: ["Devolver"],
	},
	{
		id: 11662,
		name: "Annapurna",
		domain: "annapurnainteractive.com",
		match: ["Annapurna"],
	},
	{
		id: 30651,
		name: "Warner Bros. Games",
		domain: "warnerbrosgames.com",
		match: ["Warner Bros"],
	},
	{
		id: 41,
		name: "Riot Games",
		domain: "riotgames.com",
		match: ["Riot Games"],
	},
	{ id: 58, name: "Mojang", domain: "mojang.com", match: ["Mojang"] },
	{ id: 620, name: "Bungie", domain: "bungie.net", match: ["Bungie"] },
];

/** Curated studio, or null when the id is not on the rail. */
/** Positive integer IGDB company id from a query param, or null. */
export function parseGameCompanyId(
	raw: string | number | null | undefined,
): number | null {
	const id =
		typeof raw === "number"
			? raw
			: typeof raw === "string" && raw.trim() !== ""
				? Number(raw)
				: Number.NaN;
	return Number.isInteger(id) && id > 0 ? id : null;
}

export function gameSearchStudioById(
	raw: string | number | null | undefined,
): GameSearchStudio | null {
	const id = parseGameCompanyId(raw);
	if (id == null) return null;
	return GAME_SEARCH_STUDIOS.find((studio) => studio.id === id) ?? null;
}

/** Publisher or developer text contains one of the studio's credited names. */
export function gameStudioMatchSql(studio: GameSearchStudio): SQL {
	const parts = studio.match.flatMap((label) => {
		const pattern = `%${label.replace(/[%_\\]/g, "")}%`;
		return [ilike(game.publisher, pattern), ilike(game.developer, pattern)];
	});
	return or(...parts) ?? sql`false`;
}
