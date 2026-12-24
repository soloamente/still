export type GameCatalogueSlice = "popular" | "latest" | "upcoming";

/**
 * Every IGDB game type a patron can play and log as its own title.
 * "Main Game" alone hid ~64k games — remakes (Resident Evil 4, The Last of Us
 * Part I), remasters, ports, expanded games, and standalone expansions.
 * DLC items, bundles, mods, forks, updates, and packs stay out: they are add-ons
 * or groupings of a game already listed.
 */
export const IGDB_PLAYABLE_GAME_TYPES = [
	{ id: 0, type: "Main Game" },
	{ id: 2, type: "Expansion" },
	{ id: 4, type: "Standalone Expansion" },
	{ id: 6, type: "Episode" },
	{ id: 7, type: "Season" },
	{ id: 8, type: "Remake" },
	{ id: 9, type: "Remaster" },
	{ id: 10, type: "Expanded Game" },
	{ id: 11, type: "Port" },
] as const;

/* Filter on the numeric ids (stable in IGDB) rather than the display names. */
const IGDB_MAIN_GAME_FILTER = `game_type = (${IGDB_PLAYABLE_GAME_TYPES.map((row) => row.id).join(",")})`;

export type IgdbCataloguePlatform =
	| "all"
	| "pc"
	| "playstation"
	| "xbox"
	| "nintendo";

/** IGDB `where` fragment for a lobby platform pill. PC is the Windows/Mac/Linux ids. */
export function igdbPlatformWhere(
	platform: IgdbCataloguePlatform,
): string | null {
	switch (platform) {
		case "all":
			return null;
		case "pc":
			return "platforms = (3,6,14)";
		case "playstation":
			return 'platforms.platform_family.name = "PlayStation"';
		case "xbox":
			return 'platforms.platform_family.name = "Xbox"';
		case "nintendo":
			return 'platforms.platform_family.name = "Nintendo"';
		default: {
			const unreachable: never = platform;
			return unreachable;
		}
	}
}

function catalogueWhere(base: string, platform: IgdbCataloguePlatform): string {
	const extra = igdbPlatformWhere(platform);
	return extra ? `${base} & ${extra}` : base;
}

/**
 * IGDB PopScore primitive for page visits on igdb.com.
 * `games.popularity` is not a valid field, and `total_rating_count` is the all-time list.
 * Visits alone still surface evergreen pages, so `recentPopScore` damps them by age.
 */
export const IGDB_POPSCORE_VISITS_TYPE = 1;

const POP_SCORE_YEAR_SECONDS = 365.25 * 24 * 60 * 60;

/**
 * "Popular right now" on igdb.com, from the public visit primitive.
 * A game released this month keeps its visits. A decade-old page needs
 * orders of magnitude more visits to stay ahead. Upcoming titles are
 * damped so the most-anticipated page does not take the popular rail.
 * A missing release date is a weak signal and stays near the back.
 */
export function recentPopScore(input: {
	visits: number;
	releasedAtSeconds: number | null;
	nowSeconds: number;
}): number {
	const { visits } = input;
	if (!Number.isFinite(visits) || visits <= 0) return 0;
	if (
		input.releasedAtSeconds == null ||
		!Number.isFinite(input.releasedAtSeconds)
	) {
		return visits * 0.15;
	}
	const ageYears =
		(input.nowSeconds - input.releasedAtSeconds) / POP_SCORE_YEAR_SECONDS;
	if (ageYears < 0) return visits * 0.35;
	return visits / (1 + ageYears * ageYears);
}

/* Ports stay off the popular grid only: one game can have several (Final Fantasy VII has three) and they would repeat the same poster. */
const POP_SCORE_GAME_TYPES = new Set<string>(
	IGDB_PLAYABLE_GAME_TYPES.map((row) => row.type).filter(
		(type) => type !== "Port",
	),
);

/** Visit ranking. The lobby pages this with `offset` the same way as the other slices. */
export function buildIgdbPopScoreQuery(input: {
	limit: number;
	offset?: number;
}): string {
	const offset = input.offset ?? 0;
	return `fields game_id,value; sort value desc; limit ${input.limit}; offset ${offset}; where popularity_type = ${IGDB_POPSCORE_VISITS_TYPE};`;
}

/** Fetch the visit-ranked ids in one games request. Order is applied by the caller. */
export function buildIgdbGamesByIdsQuery(input: {
	fields: string;
	ids: readonly number[];
}): string {
	return `fields ${input.fields}; where id = (${input.ids.join(",")}); limit ${input.ids.length};`;
}

/**
 * Popular rail keeps the same playable types as search and the release slices, minus ports.
 * DLC items, bundles, and erotic themes stay off the grid. The Zelda entry on igdb.com is a remake.
 */
export function isPopScoreCatalogueGame(input: {
	gameType: string | null;
	themes: readonly string[];
}): boolean {
	if (!input.gameType || !POP_SCORE_GAME_TYPES.has(input.gameType))
		return false;
	return !hasEroticTheme(input.themes);
}

export function hasEroticTheme(themes: readonly string[]): boolean {
	return themes.some((theme) => theme.toLowerCase() === "erotic");
}

/**
 * Main-game catalogue query for release slices.
 * Popular is not a games sort — it comes from `buildIgdbPopScoreQuery`.
 * `offset` is the next page — the lobby asks for another window as the patron scrolls.
 */
export function buildIgdbCatalogueQuery(input: {
	slice: Exclude<GameCatalogueSlice, "popular">;
	fields: string;
	nowSeconds: number;
	limit: number;
	offset?: number;
	platform?: IgdbCataloguePlatform;
}): string {
	const { slice, fields, nowSeconds, limit } = input;
	const offset = input.offset ?? 0;
	const platform = input.platform ?? "all";
	const tail = `limit ${limit}; offset ${offset};`;
	switch (slice) {
		case "latest":
			return `fields ${fields}; where ${catalogueWhere(`${IGDB_MAIN_GAME_FILTER} & first_release_date <= ${nowSeconds}`, platform)}; sort first_release_date desc; ${tail}`;
		case "upcoming":
			return `fields ${fields}; where ${catalogueWhere(`${IGDB_MAIN_GAME_FILTER} & first_release_date > ${nowSeconds}`, platform)}; sort first_release_date asc; ${tail}`;
		default: {
			const unreachable: never = slice;
			return unreachable;
		}
	}
}

/** Title search against IGDB, limited to playable game types. Empty text is not a search. */
export function buildIgdbGameSearchQuery(input: {
	fields: string;
	q: string;
	limit: number;
	offset?: number;
}): string {
	const escaped = input.q.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
	const offset = input.offset ?? 0;
	return `search "${escaped}"; fields ${input.fields}; where ${IGDB_MAIN_GAME_FILTER}; limit ${input.limit}; offset ${offset};`;
}

/**
 * Case-insensitive "name contains" match, for when IGDB's full-text `search`
 * comes back empty. Its index drops common words, so a title made only of them
 * ("Until Then") finds nothing even though the game exists. Best-known first.
 */
export function buildIgdbGameNameMatchQuery(input: {
	fields: string;
	q: string;
	limit: number;
	offset?: number;
}): string {
	const escaped = input.q.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
	const offset = input.offset ?? 0;
	return `fields ${input.fields}; where ${IGDB_MAIN_GAME_FILTER} & name ~ *"${escaped}"*; sort total_rating_count desc; limit ${input.limit}; offset ${offset};`;
}

/**
 * Main games credited to one IGDB company, matching facet conditions, or both.
 * An empty query sorts by rating count. A title search keeps that company clause.
 * `companyId` must already be a curated integer — it is interpolated into the query.
 */
export function buildIgdbGameStudioQuery(input: {
	fields: string;
	companyId: number | null;
	limit: number;
	offset?: number;
	q?: string;
	/** Ready-made `where` parts from `gameSearchFacetConditions`. */
	conditions?: readonly string[];
}): string {
	const offset = input.offset ?? 0;
	const where = [
		IGDB_MAIN_GAME_FILTER,
		...(input.companyId != null
			? [`involved_companies.company = ${Math.floor(input.companyId)}`]
			: []),
		...(input.conditions ?? []),
	].join(" & ");
	const tail = `limit ${input.limit}; offset ${offset};`;
	const q = input.q?.trim() ?? "";
	if (q) {
		const escaped = q.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
		return `search "${escaped}"; fields ${input.fields}; where ${where}; ${tail}`;
	}
	return `fields ${input.fields}; where ${where}; sort total_rating_count desc; ${tail}`;
}

export type GameCatalogueRow = {
	igdbId: number;
	popularity: number;
	releaseDate: string | null;
};

export function isEsrbAdultsOnly(
	ratings: readonly { board: string; label: string }[],
): boolean {
	return ratings.some(
		(rating) => rating.board === "ESRB" && rating.label === "AO",
	);
}

function time(releaseDate: string | null): number | null {
	if (!releaseDate) return null;
	const value = Date.parse(releaseDate);
	return Number.isNaN(value) ? null : value;
}

export function sortGames(
	slice: GameCatalogueSlice,
	games: readonly GameCatalogueRow[],
	now: Date,
): GameCatalogueRow[] {
	const nowMs = now.getTime();
	if (slice === "popular") {
		return [...games].sort(
			(a, b) => b.popularity - a.popularity || a.igdbId - b.igdbId,
		);
	}
	if (slice === "latest") {
		return games
			.filter((game) => {
				const released = time(game.releaseDate);
				return released !== null && released <= nowMs;
			})
			.sort((a, b) => (time(b.releaseDate) ?? 0) - (time(a.releaseDate) ?? 0));
	}
	return games
		.filter((game) => {
			const released = time(game.releaseDate);
			return released !== null && released > nowMs;
		})
		.sort((a, b) => (time(a.releaseDate) ?? 0) - (time(b.releaseDate) ?? 0));
}
