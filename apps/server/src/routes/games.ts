import {
	db,
	game,
	gameWishlist,
	list,
	listItem,
	log,
	patronSteamConnection,
	patronSteamLibrary,
	profile,
	review,
	user,
} from "@still/db";
import {
	and,
	asc,
	desc,
	eq,
	gt,
	ilike,
	isNotNull,
	isNull,
	lte,
	ne,
	type SQL,
	sql,
} from "drizzle-orm";
import { Elysia, t } from "elysia";
import { context } from "../context";
import { buildAdultBlockedGamePayload } from "../lib/adult-content-policy";
import { getShowAdultContentForUser } from "../lib/adult-content-user-pref";
import {
	contentVisibilityWhere,
	visibilitySchema,
} from "../lib/content-visibility";
import { fetchGameAwards } from "../lib/game-awards";
import {
	buildIgdbCatalogueQuery,
	buildIgdbGameNameMatchQuery,
	buildIgdbGameSearchQuery,
	buildIgdbGameStudioQuery,
	buildIgdbGamesByIdsQuery,
	buildIgdbPopScoreQuery,
	type GameCatalogueSlice,
	hasEroticTheme,
	isPopScoreCatalogueGame,
	recentPopScore,
} from "../lib/game-catalogue";
import { gameCommunityPlay } from "../lib/game-community-play";
import { gameCommunityScore } from "../lib/game-community-score";
import { fetchGameDetailExtras } from "../lib/game-detail-extras";
import {
	fetchGamesForYouToday,
	fetchGamesPlaying,
} from "../lib/game-for-you-load";
import { fetchFriendsWhoPlayedGame } from "../lib/game-friends-played";
import {
	type IgdbGamePayload,
	mapIgdbGame,
	mapTimeToBeat,
} from "../lib/game-igdb-map";
import {
	IGDB_TITLE_LOGO_FIELDS,
	type IgdbArtworkRow,
	pickIgdbTitleLogoUrl,
} from "../lib/game-igdb-title-logo";
import { fetchGameCredits, fetchGameMedia } from "../lib/game-media-credits";
import {
	type GamePlatformGroup,
	type GamePlatformPill,
	matchesPlatformPill,
} from "../lib/game-platform";
import {
	parseGameCatalogueLimit,
	parseGameCatalogueOffset,
	pricePayloadForWatchRegion,
	readCachedGamePriceRegion,
	resolveGamePricePayloadAfterRefresh,
	type StoredGamePricePayload,
	shouldRefreshGameSteamPrice,
} from "../lib/game-price-cache";
import {
	type GameSearchFacet,
	gameSearchFacetConditions,
	parseGameSearchFacets,
} from "../lib/game-search-facets";
import { rankGameMatches } from "../lib/game-search-rank";
import {
	GAME_SEARCH_STUDIOS,
	type GameSearchStudio,
	gameSearchStudioById,
	gameStudioMatchSql,
	parseGameCompanyId,
} from "../lib/game-search-studios";
import {
	buildGameAchievementsPayload,
	fetchSteamAchievementDefinitions,
	fetchSteamPlayerAchievements,
	type GameAchievementViewerState,
} from "../lib/game-steam-achievements";
import {
	importSteamDiaryEntries,
	loadSteamDiaryCandidates,
	steamLibraryAppIdsToResolve,
	storeGameTimeToBeat,
} from "../lib/game-steam-diary-db";
import {
	fetchPatronSteamReviewForApp,
	fetchSteamAppDetails,
} from "../lib/game-steam-fetch";
import {
	mapSteamAppDetails,
	resolveGameTrailerUrl,
	type SteamAppDetailsPayload,
} from "../lib/game-steam-map";
import {
	buildSteamConnectCallbackUrl,
	buildSteamOpenIdRedirectUrl,
	clearSteamConnectCookie,
	createSteamConnectNonce,
	parseSteamConnectReturn,
	readSteamConnectNonceFromCookieHeader,
	serializeSteamConnectCookie,
	steamConnectSettingsPath,
	validateSteamOpenIdCallbackParams,
	verifySteamOpenIdCallback,
	webAppOriginForSteamConnect,
} from "../lib/game-steam-openid";
import {
	applySteamReviewDeletionForPatronGame,
	findReviewBySteamRecommendationId,
	findSyncedGameReviewForPatron,
	upsertPatronGameReviewFromSteam,
} from "../lib/game-steam-review-publish";
import { readSteamSyncSummary } from "../lib/game-steam-sync";
import {
	cachedGamesForSteamApps,
	runSteamSyncForPatron,
} from "../lib/game-steam-sync-db";
import {
	type GamePlatformLogo,
	type GameStoreOffer,
	loadItadGameOffers,
	platformLogosFromIgdb,
	resolveGameStoreOffers,
} from "../lib/game-store-offers";
import { readGameStoreRegionPref } from "../lib/game-store-region";
import { withCoverPosterPaths } from "../lib/list-cover-posters";
import { fetchFollowingRatingsForGame } from "../lib/movie-following-ratings";
import { isNsfwGame } from "../lib/nsfw-artwork";
import {
	fetchPatronAvatarBadgeMaps,
	patronAvatarBadgeFields,
} from "../lib/patron-avatar-badge";
import { loadPatronPreferences } from "../lib/patron-preferences";
import { readAvatarIsAnimatedPref } from "../lib/profile-media";
import { hit } from "../lib/rate-limit";
import {
	assertEmailVerified,
	EmailVerificationRequiredError,
	emailVerificationRequiredBody,
	isPublicContentVisibility,
} from "../lib/require-verified-email";
import { buildGameSearchHit } from "../lib/search-catalog-results";

type IgdbGameFetchPayload = IgdbGamePayload & {
	external_games?: readonly {
		category?: number | null;
		external_game_source?: number | null;
		uid?: string | null;
	}[];
	screenshots?: readonly { image_id?: string | null }[];
	videos?: readonly { video_id?: string | null }[];
	game_type?: { type?: string | null } | null;
	themes?: readonly { name?: string | null }[];
};

const GAME_SYNC_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const STEAM_EXTERNAL_SOURCE = 1;
/**
 * Fields IGDB accepts on `games`. Platforms expand as platform records.
 * Time to beat is a separate `game_time_to_beats` query, one game at a time.
 * Popular order is PopScore visits, not a sort on this field list.
 */
const IGDB_GAME_FIELDS = [
	"name",
	"summary",
	"cover.image_id",
	"first_release_date",
	"platforms.id",
	"platforms.name",
	"platforms.platform_logo.image_id",
	"platforms.platform_family.name",
	"involved_companies.company.id",
	"involved_companies.company.name",
	"involved_companies.company.logo.image_id",
	"involved_companies.developer",
	"involved_companies.publisher",
	"genres.name",
	"age_ratings.rating_category.rating",
	"age_ratings.organization.name",
	"screenshots.image_id",
	"videos.video_id",
	"external_games.external_game_source",
	"external_games.uid",
	"version_parent",
	"total_rating_count",
	"game_type.type",
	/* Marks erotic games that are not ESRB AO: blurred covers, and off the popular rail. */
	"themes.name",
].join(",");

type GameGridRow = {
	igdbId: number;
	title: string;
	year: number | null;
	coverUrl: string | null;
	releaseDate: Date | null;
	popularity: number | null;
	platforms: string[];
	/** The cover may be explicit; the web app blurs it unless that is turned off. */
	nsfw: boolean;
	adultsOnly: boolean;
};

type GameDetailPayload = {
	/** IGDB's Erotic theme. Missing means the row was stored before themes were requested. */
	isErotic?: boolean;
	timeToBeat?: {
		mainStory?: number;
		mainAndExtras?: number;
		completionist?: number;
	};
	screenshots?: string[];
	trailerUrl?: string | null;
	storeNames?: string[];
	/** IGDB platform marks. Missing means the row was stored before logos were requested. */
	platformLogos?: GamePlatformLogo[];
	/** Missing means the row was stored before genres were requested. Empty is a real result. */
	genres?: string[];
	studios?: { id?: number; name: string; logoUrl: string | null }[];
	/** Set once the edition/bundle Steam lookup ran for a PC game without a Steam id. */
	steamLookupDone?: boolean;
	/** Set once the Steam app was checked for being a demo. */
	steamAppChecked?: boolean;
	/** Steam's transparent title logo; `null` once checked and absent. */
	titleLogoUrl?: string | null;
	/** Set once the IGDB logo artworks were checked. */
	igdbLogoChecked?: boolean;
	/** IGDB logo artwork (white, else color) — preferred over Steam's. */
	igdbTitleLogoUrl?: string | null;
};

type GamePricePayload = StoredGamePricePayload & {
	steamMovies?: Pick<SteamAppDetailsPayload, "movies">;
};

let cachedIgdbToken: { token: string; expiresAt: number } | null = null;

function igdbClientConfigured(): boolean {
	const id = process.env.TWITCH_CLIENT_ID?.trim();
	const secret = process.env.TWITCH_CLIENT_SECRET?.trim();
	return Boolean(id && secret);
}

/** Twitch app token for IGDB — skipped when credentials are absent. */
async function getIgdbAccessToken(): Promise<string | null> {
	if (!igdbClientConfigured()) return null;
	const now = Date.now();
	if (cachedIgdbToken && cachedIgdbToken.expiresAt > now + 60_000) {
		return cachedIgdbToken.token;
	}
	try {
		const clientId = process.env.TWITCH_CLIENT_ID?.trim() ?? "";
		const clientSecret = process.env.TWITCH_CLIENT_SECRET?.trim() ?? "";
		const res = await fetch(
			`https://id.twitch.tv/oauth2/token?client_id=${encodeURIComponent(clientId)}&client_secret=${encodeURIComponent(clientSecret)}&grant_type=client_credentials`,
			{ method: "POST" },
		);
		if (!res.ok) return null;
		const body = (await res.json()) as {
			access_token?: string;
			expires_in?: number;
		};
		if (!body.access_token) return null;
		cachedIgdbToken = {
			token: body.access_token,
			expiresAt: now + (body.expires_in ?? 3600) * 1000,
		};
		return body.access_token;
	} catch {
		return null;
	}
}

export async function postIgdb(
	path: string,
	body: string,
): Promise<unknown | null> {
	try {
		const token = await getIgdbAccessToken();
		if (!token) return null;
		const clientId = process.env.TWITCH_CLIENT_ID?.trim() ?? "";
		const res = await fetch(`https://api.igdb.com/v4/${path}`, {
			method: "POST",
			headers: {
				"Client-ID": clientId,
				Authorization: `Bearer ${token}`,
				Accept: "application/json",
				"Content-Type": "text/plain",
			},
			body,
		});
		if (!res.ok) {
			const detail = await res.text();
			console.error(`[igdb] ${path} ${res.status} ${detail.slice(0, 300)}`);
			return null;
		}
		return await res.json();
	} catch (error) {
		console.error(`[igdb] ${path} request failed`, error);
		return null;
	}
}

async function fetchIgdbTimeToBeat(
	igdbId: number,
): Promise<IgdbGamePayload["time_to_beat"]> {
	const rows = (await postIgdb(
		"game_time_to_beats",
		`fields hastily,normally,completely; where game_id = ${igdbId}; limit 1;`,
	)) as
		| {
				hastily?: number | null;
				normally?: number | null;
				completely?: number | null;
		  }[]
		| null;
	return rows?.[0] ?? null;
}

async function fetchIgdbGameById(
	igdbId: number,
): Promise<IgdbGameFetchPayload | null> {
	const rows = (await postIgdb(
		"games",
		`fields ${IGDB_GAME_FIELDS}; where id = ${igdbId};`,
	)) as IgdbGameFetchPayload[] | null;
	const row = rows?.[0];
	if (!row) return null;
	const timeToBeat = await fetchIgdbTimeToBeat(igdbId);
	return timeToBeat ? { ...row, time_to_beat: timeToBeat } : row;
}

/** IGDB `external_games` uid list per request (quoted strings). */
const IGDB_STEAM_UID_CHUNK = 100;

/**
 * Steam app id → IGDB game id. Cached `game` rows first, then IGDB
 * `external_games` (Steam source) for the rest; matched games are upserted so
 * the wishlist FK holds. Non-browseable IGDB entries stay unmatched.
 */
async function resolveGamesForSteamApps(
	appIds: readonly number[],
): Promise<Map<number, number>> {
	const map = await cachedGamesForSteamApps(appIds);
	const missing = appIds.filter((id) => !map.has(id));
	for (let i = 0; i < missing.length; i += IGDB_STEAM_UID_CHUNK) {
		const chunk = missing.slice(i, i + IGDB_STEAM_UID_CHUNK);
		const links = (await postIgdb(
			"external_games",
			`fields game,uid; where external_game_source = ${STEAM_EXTERNAL_SOURCE} & uid = (${chunk.map((id) => `"${id}"`).join(",")}); limit 500;`,
		)) as { game?: number | null; uid?: string | null }[] | null;
		const appByGame = new Map<number, number>();
		for (const link of links ?? []) {
			const appId = Number.parseInt(link.uid ?? "", 10);
			if (typeof link.game !== "number" || !Number.isFinite(appId)) continue;
			if (!appByGame.has(link.game)) appByGame.set(link.game, appId);
		}
		if (appByGame.size === 0) continue;
		const payloads = (await postIgdb(
			"games",
			`fields ${IGDB_GAME_FIELDS}; where id = (${[...appByGame.keys()].join(",")}); limit 500;`,
		)) as IgdbGameFetchPayload[] | null;
		for (const payload of payloads ?? []) {
			const appId = appByGame.get(payload.id);
			if (appId == null || map.has(appId)) continue;
			const row = await upsertGameFromIgdb(payload);
			if (row) map.set(appId, row.igdbId);
		}
	}
	return map;
}

/** IGDB `game_time_to_beats` ids per request. */
const IGDB_TIME_TO_BEAT_CHUNK = 100;
/** Background (on app open) Steam syncs run at most this often per patron. */
const STEAM_AUTO_SYNC_MIN_AGE_MS = 24 * 60 * 60 * 1000;

/** Batch time to beat for games that never had it looked up. */
async function fillMissingTimeToBeat(
	igdbIds: readonly number[],
): Promise<void> {
	for (let i = 0; i < igdbIds.length; i += IGDB_TIME_TO_BEAT_CHUNK) {
		const chunk = igdbIds.slice(i, i + IGDB_TIME_TO_BEAT_CHUNK);
		const rows = (await postIgdb(
			"game_time_to_beats",
			`fields game_id,hastily,normally,completely; where game_id = (${chunk.join(",")}); limit 500;`,
		)) as
			| (NonNullable<IgdbGamePayload["time_to_beat"]> & {
					game_id?: number | null;
			  })[]
			| null;
		if (rows == null) continue; // IGDB down — try again next sync.
		const byGame = new Map<number, Record<string, number>>();
		for (const row of rows) {
			if (typeof row.game_id !== "number") continue;
			byGame.set(row.game_id, mapTimeToBeat(row) ?? {});
		}
		await storeGameTimeToBeat(
			chunk.map((igdbId) => ({
				igdbId,
				timeToBeat: byGame.get(igdbId) ?? {},
			})),
		);
	}
}

/**
 * After a library sync: match played games on IGDB, then make sure each
 * suggestion has a time to beat so "Finished" can be guessed. Returns how many
 * games the patron should be asked about.
 */
async function refreshSteamDiaryCandidates(userId: string): Promise<number> {
	const unresolved = await steamLibraryAppIdsToResolve(userId);
	if (unresolved.length > 0) await resolveGamesForSteamApps(unresolved);
	const first = await loadSteamDiaryCandidates(userId);
	const missing = first
		.filter((row) => !row.hasTimeToBeat)
		.map((row) => row.igdbId);
	if (missing.length === 0) return first.length;
	await fillMissingTimeToBeat(missing);
	return (await loadSteamDiaryCandidates(userId)).length;
}

/**
 * IGDB often lists the Steam app on a version ("Complete Edition") or a
 * bundle rather than the base game. Look there once for PC games without one.
 */
async function findSteamAppIdViaRelatedGames(
	igdbId: number,
): Promise<number | null> {
	const versions = (await postIgdb(
		"games",
		`fields external_games.external_game_source,external_games.uid; where version_parent = ${igdbId}; limit 20;`,
	)) as IgdbGameFetchPayload[] | null;
	for (const version of versions ?? []) {
		const appId = resolveSteamAppId(version);
		if (appId != null) return appId;
	}
	const [base] = ((await postIgdb(
		"games",
		`fields bundles.external_games.external_game_source,bundles.external_games.uid; where id = ${igdbId};`,
	)) ?? []) as { bundles?: IgdbGameFetchPayload[] }[];
	for (const bundle of base?.bundles ?? []) {
		const appId = resolveSteamAppId(bundle);
		if (appId != null) return appId;
	}
	return null;
}

/** When a Steam app is a demo, the app id of its full game. */
async function steamFullGameIdForDemo(
	steamAppId: number,
): Promise<number | null> {
	try {
		const res = await fetch(
			`https://store.steampowered.com/api/appdetails?appids=${steamAppId}&filters=basic`,
			{ signal: AbortSignal.timeout(8000) },
		);
		if (!res.ok) return null;
		const json = (await res.json()) as Record<
			string,
			{
				success?: boolean;
				data?: { type?: string; fullgame?: { appid?: string | number } };
			}
		>;
		const data = json[String(steamAppId)]?.data;
		if (data?.type !== "demo") return null;
		const full = Number(data.fullgame?.appid);
		return Number.isInteger(full) && full > 0 ? full : null;
	} catch {
		return null;
	}
}

/**
 * Steam's transparent title logo (the library logo) when the game has one.
 * Newer games keep it behind a hashed path the public API does not expose,
 * so those fall back to the text title.
 */
async function findSteamTitleLogoUrl(
	steamAppId: number,
): Promise<string | null> {
	const url = `https://cdn.cloudflare.steamstatic.com/steam/apps/${steamAppId}/logo.png`;
	try {
		const res = await fetch(url, {
			method: "HEAD",
			signal: AbortSignal.timeout(6000),
		});
		const type = res.headers.get("content-type") ?? "";
		return res.ok && type.startsWith("image/") ? url : null;
	} catch {
		return null;
	}
}

function platformGroupsFromStored(platforms: string[]): GamePlatformGroup[] {
	return platforms.filter((entry): entry is GamePlatformGroup =>
		["pc", "playstation", "xbox", "nintendo", "other"].includes(entry),
	);
}

function storeNamesForGroups(
	groups: readonly GamePlatformGroup[],
	steamAppId: number | null,
): string[] {
	const names: string[] = [];
	if (groups.includes("pc")) {
		if (steamAppId != null) names.push("Steam");
		names.push("PC");
	}
	if (groups.includes("playstation")) names.push("PlayStation Store");
	if (groups.includes("xbox")) names.push("Xbox Store");
	if (groups.includes("nintendo")) names.push("Nintendo eShop");
	return [...new Set(names)];
}

function screenshotUrls(imageIds: readonly string[] | undefined): string[] {
	if (!imageIds?.length) return [];
	return imageIds.map(
		(id) => `https://images.igdb.com/igdb/image/upload/t_1080p/${id}.jpg`,
	);
}

function resolveSteamAppId(payload: IgdbGameFetchPayload): number | null {
	for (const entry of payload.external_games ?? []) {
		const source = entry.external_game_source ?? entry.category;
		if (source === STEAM_EXTERNAL_SOURCE && entry.uid) {
			const parsed = Number.parseInt(entry.uid, 10);
			if (Number.isFinite(parsed)) return parsed;
		}
	}
	return null;
}

function buildDetailPayloadFromIgdb(
	payload: IgdbGameFetchPayload,
): GameDetailPayload {
	const mapped = mapIgdbGame(payload);
	const screenshotIds =
		payload.screenshots
			?.map((shot) => shot.image_id?.trim())
			.filter((id): id is string => Boolean(id)) ?? [];
	const videoId = payload.videos?.[0]?.video_id?.trim() ?? null;
	const groups = mapped.columns.platforms;
	return {
		...(mapped.detailPayload.timeToBeat
			? { timeToBeat: mapped.detailPayload.timeToBeat }
			: {}),
		screenshots: screenshotUrls(screenshotIds),
		trailerUrl: videoId ? `https://www.youtube.com/watch?v=${videoId}` : null,
		storeNames: storeNamesForGroups(groups, resolveSteamAppId(payload)),
		platformLogos: platformLogosFromIgdb(payload.platforms),
		genres: mapped.detailPayload.genres ?? [],
		studios: mapped.detailPayload.studios ?? [],
		isErotic: hasEroticTheme(themeNames(payload)),
	};
}

async function upsertGameFromIgdb(
	payload: IgdbGameFetchPayload,
	popularity?: number,
): Promise<GameGridRow | null> {
	const mapped = mapIgdbGame(payload);
	if (!mapped.columns.browseable) return null;
	const steamAppId = resolveSteamAppId(payload);
	const detailPayload = buildDetailPayloadFromIgdb(payload);
	const releaseDate = mapped.columns.releaseDate
		? new Date(mapped.columns.releaseDate)
		: null;
	const now = new Date();
	const score = popularity ?? mapped.columns.popularity;
	await db
		.insert(game)
		.values({
			igdbId: mapped.columns.igdbId,
			title: mapped.columns.title,
			year: mapped.columns.year,
			summary: mapped.columns.summary,
			coverUrl: mapped.columns.coverUrl,
			releaseDate,
			popularity: score,
			platforms: mapped.columns.platforms,
			developer: mapped.columns.developer,
			publisher: mapped.columns.publisher,
			steamAppId,
			adultsOnly: mapped.columns.adultsOnly,
			detailPayload,
			lastSyncedAt: now,
		})
		.onConflictDoUpdate({
			target: game.igdbId,
			set: {
				title: mapped.columns.title,
				year: mapped.columns.year,
				summary: mapped.columns.summary,
				coverUrl: mapped.columns.coverUrl,
				releaseDate,
				// A detail refresh must not replace a stored PopScore.
				...(popularity !== undefined ? { popularity: score } : {}),
				platforms: mapped.columns.platforms,
				developer: mapped.columns.developer,
				publisher: mapped.columns.publisher,
				// IGDB often keeps the Steam id on an edition — keep one found earlier.
				steamAppId: steamAppId ?? sql`${game.steamAppId}`,
				adultsOnly: mapped.columns.adultsOnly,
				detailPayload,
				lastSyncedAt: now,
			},
		});
	return {
		igdbId: mapped.columns.igdbId,
		title: mapped.columns.title,
		year: mapped.columns.year,
		coverUrl: mapped.columns.coverUrl,
		releaseDate,
		popularity: score,
		platforms: mapped.columns.platforms,
		adultsOnly: mapped.columns.adultsOnly,
		nsfw: isNsfwGame({
			adultsOnly: mapped.columns.adultsOnly,
			themes: themeNames(payload),
		}),
	};
}

function isStale(lastSyncedAt: Date, maxAgeMs: number): boolean {
	return Date.now() - lastSyncedAt.getTime() > maxAgeMs;
}

function formatPrice(price: NonNullable<GamePricePayload["price"]>): string {
	try {
		return new Intl.NumberFormat(undefined, {
			style: "currency",
			currency: price.currency,
		}).format(price.finalCents / 100);
	} catch {
		return `${(price.finalCents / 100).toFixed(2)} ${price.currency}`;
	}
}

async function refreshSteamPrice(
	igdbId: number,
	steamAppId: number,
	region: string,
	existingDetail: GameDetailPayload,
): Promise<GamePricePayload | null> {
	const steamData = await fetchSteamAppDetails(steamAppId, region);
	if (!steamData) return null;
	const mapped = mapSteamAppDetails(steamData, region);
	const trailerUrl = resolveGameTrailerUrl(
		steamData,
		existingDetail.trailerUrl?.includes("youtube")
			? (existingDetail.trailerUrl.split("v=")[1] ?? null)
			: null,
	);
	const nextDetail: GameDetailPayload = {
		...existingDetail,
		...(trailerUrl ? { trailerUrl } : {}),
	};
	const pricePayload: GamePricePayload = {
		region: region.toLowerCase(),
		...(mapped.price ? { price: mapped.price } : {}),
		requirements: mapped.requirements,
		requirementsByPlatform: mapped.requirementsByPlatform,
		dlc: mapped.dlc,
		achievements: mapped.achievements,
		steamMovies: { movies: steamData.movies },
	};
	await db
		.update(game)
		.set({
			pricePayload,
			detailPayload: nextDetail,
			priceSyncedAt: new Date(),
		})
		.where(eq(game.igdbId, igdbId));
	return pricePayload;
}

function serializeGridRow(row: GameGridRow) {
	return {
		igdbId: row.igdbId,
		title: row.title,
		year: row.year,
		coverUrl: row.coverUrl,
		releaseDate: row.releaseDate?.toISOString() ?? null,
		popularity: row.popularity,
		nsfw: row.nsfw,
	};
}

/** Rows saved before themes were kept have no `isErotic` until they sync again. */
const gameIsNsfwSql = sql<boolean>`(${game.adultsOnly} or coalesce((${game.detailPayload}->>'isErotic')::boolean, false))`;

function buildCatalogueWhere(input: {
	showAdultContent: boolean;
	platform: GamePlatformPill;
	slice: GameCatalogueSlice;
	now: Date;
}): SQL | undefined {
	const parts: SQL[] = [];
	if (!input.showAdultContent) {
		parts.push(sql`not ${gameIsNsfwSql}`);
	}
	if (input.platform !== "all") {
		parts.push(
			sql`${game.platforms} @> ${JSON.stringify([input.platform])}::jsonb`,
		);
	}
	if (input.slice === "latest") {
		parts.push(isNotNull(game.releaseDate));
		parts.push(lte(game.releaseDate, input.now));
	} else if (input.slice === "upcoming") {
		parts.push(isNotNull(game.releaseDate));
		parts.push(gt(game.releaseDate, input.now));
	}
	return parts.length ? and(...parts) : undefined;
}

function catalogueOrderBy(slice: GameCatalogueSlice) {
	if (slice === "latest") {
		return [desc(game.releaseDate), asc(game.igdbId)];
	}
	if (slice === "upcoming") {
		return [asc(game.releaseDate), asc(game.igdbId)];
	}
	return [desc(game.popularity), asc(game.igdbId)];
}

type CataloguePage = {
	games: ReturnType<typeof serializeGridRow>[];
	hasMore: boolean;
	nextOffset: number;
};

function parseOffsetParam(raw: string | number | undefined): number {
	if (typeof raw === "number") return parseGameCatalogueOffset(raw);
	if (typeof raw !== "string" || raw.trim() === "") return 0;
	return parseGameCatalogueOffset(Number(raw));
}

function acceptCatalogueRow(
	row: GameGridRow,
	input: { showAdultContent: boolean; platform: GamePlatformPill },
): boolean {
	if (!input.showAdultContent && row.nsfw) return false;
	return matchesPlatformPill(
		platformGroupsFromStored(row.platforms),
		input.platform,
	);
}

/**
 * One IGDB window. A platform clause that IGDB rejects falls back to the unfiltered page.
 * Popular is not served here — that slice is PopScore visits.
 */
async function postIgdbCatalogueWindow(input: {
	slice: Exclude<GameCatalogueSlice, "popular">;
	platform: GamePlatformPill;
	limit: number;
	offset: number;
	nowSeconds: number;
	search?: string;
}): Promise<IgdbGameFetchPayload[] | null> {
	const query = input.search
		? buildIgdbGameSearchQuery({
				fields: IGDB_GAME_FIELDS,
				q: input.search,
				limit: input.limit,
				offset: input.offset,
			})
		: buildIgdbCatalogueQuery({
				slice: input.slice,
				fields: IGDB_GAME_FIELDS,
				nowSeconds: input.nowSeconds,
				limit: input.limit,
				offset: input.offset,
				platform: input.platform,
			});
	const raw = (await postIgdb("games", query)) as IgdbGameFetchPayload[] | null;
	if (input.search && raw?.length === 0) {
		/* Full-text search ignores common words; retry as a name match (same window). */
		console.info(
			`[games] search empty, name-match fallback q="${input.search}" offset=${input.offset}`,
		);
		return (await postIgdb(
			"games",
			buildIgdbGameNameMatchQuery({
				fields: IGDB_GAME_FIELDS,
				q: input.search,
				limit: input.limit,
				offset: input.offset,
			}),
		)) as IgdbGameFetchPayload[] | null;
	}
	if (raw || input.platform === "all" || input.search) return raw;
	const fallback = buildIgdbCatalogueQuery({
		slice: input.slice,
		fields: IGDB_GAME_FIELDS,
		nowSeconds: input.nowSeconds,
		limit: input.limit,
		offset: input.offset,
		platform: "all",
	});
	return (await postIgdb("games", fallback)) as IgdbGameFetchPayload[] | null;
}

function themeNames(payload: IgdbGameFetchPayload): string[] {
	return (payload.themes ?? [])
		.map((theme) => theme.name?.trim() ?? "")
		.filter((name) => name.length > 0);
}

/**
 * One scroll window of recent PopScore.
 * Visits are damped by years since release, then paged.
 */
async function readIgdbPopScorePage(input: {
	platform: GamePlatformPill;
	showAdultContent: boolean;
	limit: number;
	offset: number;
}): Promise<CataloguePage | null> {
	const pool = Math.min(400, Math.max(160, input.offset + input.limit + 80));
	const primitives = (await postIgdb(
		"popularity_primitives",
		buildIgdbPopScoreQuery({ limit: pool, offset: 0 }),
	)) as { game_id?: number; value?: number }[] | null;
	if (!primitives) return null;
	const ids = primitives.flatMap((row) =>
		typeof row.game_id === "number" ? [row.game_id] : [],
	);
	const raw = ids.length
		? ((await postIgdb(
				"games",
				buildIgdbGamesByIdsQuery({
					fields: IGDB_GAME_FIELDS,
					ids,
				}),
			)) as IgdbGameFetchPayload[] | null)
		: [];
	if (!raw) return null;
	const byId = new Map(raw.map((payload) => [payload.id, payload]));
	const nowSeconds = Math.floor(Date.now() / 1000);
	const ranked: { payload: IgdbGameFetchPayload; score: number }[] = [];
	const seen = new Set<number>();
	for (const row of primitives) {
		const visits = row.value;
		if (typeof row.game_id !== "number" || typeof visits !== "number") continue;
		if (seen.has(row.game_id)) continue;
		seen.add(row.game_id);
		const payload = byId.get(row.game_id);
		if (
			!payload ||
			!isPopScoreCatalogueGame({
				gameType: payload.game_type?.type ?? null,
				themes: themeNames(payload),
			})
		) {
			continue;
		}
		const mapped = mapIgdbGame(payload);
		if (!mapped.columns.browseable) continue;
		if (!input.showAdultContent && mapped.columns.adultsOnly) continue;
		if (!matchesPlatformPill(mapped.columns.platforms, input.platform))
			continue;
		const score = recentPopScore({
			visits,
			releasedAtSeconds: payload.first_release_date ?? null,
			nowSeconds,
		});
		if (score <= 0) continue;
		ranked.push({ payload, score });
	}
	ranked.sort((a, b) => b.score - a.score || a.payload.id - b.payload.id);
	const page = ranked.slice(input.offset, input.offset + input.limit);
	const games: CataloguePage["games"] = [];
	for (const entry of page) {
		const saved = await upsertGameFromIgdb(entry.payload, entry.score);
		if (!saved) continue;
		games.push(serializeGridRow(saved));
	}
	return {
		games,
		hasMore: input.offset + page.length < ranked.length,
		nextOffset: input.offset + games.length,
	};
}

/**
 * One scroll window from IGDB, saved into the local table so detail pages can open.
 * Walks ahead when a platform or adults-only filter drops rows, and stops at a full page.
 */
async function readIgdbCataloguePage(input: {
	slice: GameCatalogueSlice;
	platform: GamePlatformPill;
	showAdultContent: boolean;
	limit: number;
	offset: number;
	search?: string;
}): Promise<CataloguePage | null> {
	if (input.slice === "popular" && !input.search) {
		return readIgdbPopScorePage(input);
	}
	const releaseSlice = input.slice === "popular" ? "latest" : input.slice;
	const games: CataloguePage["games"] = [];
	let cursor = input.offset;
	let hasMore = true;
	const nowSeconds = Math.floor(Date.now() / 1000);
	for (
		let pass = 0;
		pass < 6 && games.length < input.limit && hasMore;
		pass++
	) {
		const raw = await postIgdbCatalogueWindow({
			slice: releaseSlice,
			platform: input.search ? "all" : input.platform,
			limit: input.limit,
			offset: cursor,
			nowSeconds,
			search: input.search,
		});
		if (!raw) return null;
		hasMore = raw.length === input.limit;
		if (raw.length === 0) {
			hasMore = false;
			break;
		}
		const batchStart = cursor;
		for (const payload of raw) {
			cursor += 1;
			const row = await upsertGameFromIgdb(payload);
			if (!row || !acceptCatalogueRow(row, input)) continue;
			games.push(serializeGridRow(row));
			if (games.length === input.limit) {
				const consumedBatch = cursor === batchStart + raw.length;
				return {
					games,
					hasMore: !consumedBatch || raw.length === input.limit,
					nextOffset: cursor,
				};
			}
		}
	}
	return { games, hasMore, nextOffset: cursor };
}

async function readIgdbStudioPage(input: {
	studio: Pick<GameSearchStudio, "id"> | null;
	facets?: readonly GameSearchFacet[];
	showAdultContent: boolean;
	limit: number;
	offset: number;
	search?: string;
}): Promise<CataloguePage | null> {
	// Every match would be dropped, so do not page through them.
	if (
		!input.showAdultContent &&
		input.facets?.some((facet) => hasEroticTheme([facet.value]))
	) {
		return { games: [], hasMore: false, nextOffset: input.offset };
	}
	const raw = (await postIgdb(
		"games",
		buildIgdbGameStudioQuery({
			fields: IGDB_GAME_FIELDS,
			companyId: input.studio?.id ?? null,
			conditions: gameSearchFacetConditions(input.facets ?? []),
			limit: input.limit,
			offset: input.offset,
			q: input.search,
		}),
	)) as IgdbGameFetchPayload[] | null;
	if (!raw) return null;
	const games: CataloguePage["games"] = [];
	for (const payload of raw) {
		const row = await upsertGameFromIgdb(payload);
		if (
			!row ||
			!acceptCatalogueRow(row, {
				showAdultContent: input.showAdultContent,
				platform: "all",
			})
		) {
			continue;
		}
		games.push(serializeGridRow(row));
	}
	return {
		games,
		hasMore: raw.length === input.limit,
		nextOffset: input.offset + raw.length,
	};
}

async function readLocalCataloguePage(input: {
	slice: GameCatalogueSlice;
	platform: GamePlatformPill;
	showAdultContent: boolean;
	limit: number;
	offset: number;
	search?: string;
	studio?: GameSearchStudio | null;
}): Promise<CataloguePage> {
	const now = new Date();
	const whereParts: SQL[] = [];
	const catalogueWhere = buildCatalogueWhere({
		showAdultContent: input.showAdultContent,
		platform: input.platform,
		slice: input.search || input.studio ? "popular" : input.slice,
		now,
	});
	if (catalogueWhere) whereParts.push(catalogueWhere);
	if (input.studio) whereParts.push(gameStudioMatchSql(input.studio));
	if (input.search) whereParts.push(ilike(game.title, `%${input.search}%`));
	const where = whereParts.length ? and(...whereParts) : undefined;
	const orderBy =
		input.search || input.studio
			? [desc(game.popularity), asc(game.igdbId)]
			: catalogueOrderBy(input.slice);
	const baseQuery = db
		.select({
			igdbId: game.igdbId,
			title: game.title,
			year: game.year,
			coverUrl: game.coverUrl,
			releaseDate: game.releaseDate,
			popularity: game.popularity,
			nsfw: gameIsNsfwSql,
		})
		.from(game)
		.orderBy(...orderBy)
		.limit(input.limit)
		.offset(input.offset);
	const rows = where ? await baseQuery.where(where) : await baseQuery;
	return {
		games: rows.map((row) => serializeGridRow(row as GameGridRow)),
		hasMore: rows.length === input.limit,
		nextOffset: input.offset + rows.length,
	};
}

/** Makes sure a `game` row exists before something points at it. */
export async function ensureGameCached(igdbId: number): Promise<boolean> {
	const [existing] = await db
		.select({ id: game.igdbId })
		.from(game)
		.where(eq(game.igdbId, igdbId))
		.limit(1);
	if (existing) return true;
	const payload = await fetchIgdbGameById(igdbId);
	if (!payload) return false;
	return (await upsertGameFromIgdb(payload)) != null;
}

export const gamesRoute = new Elysia({ prefix: "/api/games", tags: ["games"] })
	.use(context)
	.get(
		"/",
		async ({ query, user }) => {
			const slice = (query.slice ?? "popular") as GameCatalogueSlice;
			const platform = (query.platform ?? "all") as GamePlatformPill;
			const limit = parseGameCatalogueLimit(query.limit);
			const offset = parseOffsetParam(query.offset);
			const showAdultContent = await getShowAdultContentForUser(user?.id);
			const page =
				(await readIgdbCataloguePage({
					slice,
					platform,
					showAdultContent,
					limit,
					offset,
				})) ??
				(await readLocalCataloguePage({
					slice,
					platform,
					showAdultContent,
					limit,
					offset,
				}));
			return {
				games: page.games,
				slice,
				platform,
				offset,
				hasMore: page.hasMore,
				nextOffset: page.nextOffset,
			};
		},
		{
			query: t.Object({
				slice: t.Optional(
					t.Union([
						t.Literal("popular"),
						t.Literal("latest"),
						t.Literal("upcoming"),
					]),
				),
				platform: t.Optional(
					t.Union([
						t.Literal("all"),
						t.Literal("pc"),
						t.Literal("playstation"),
						t.Literal("xbox"),
						t.Literal("nintendo"),
					]),
				),
				limit: t.Optional(t.Number()),
				offset: t.Optional(t.String()),
			}),
		},
	)
	.get("/studios", () => ({
		studios: GAME_SEARCH_STUDIOS.map((studio) => ({
			id: studio.id,
			name: studio.name,
			domain: studio.domain,
		})),
	}))
	.get(
		"/search",
		async ({ query, request, user }) => {
			const q = (query.q ?? "").trim();
			// Repeatable, so it is read from the URL rather than the parsed query.
			const facets = parseGameSearchFacets(
				new URL(request.url).searchParams.getAll("facet"),
			);
			const limit = Math.min(Math.max(1, Number(query.limit ?? 20) || 20), 40);
			const offset = parseOffsetParam(query.offset);
			const showAdultContent = await getShowAdultContentForUser(user?.id);
			// Any IGDB company (rail logo or a game page's studio credit). Rail
			// studios also know their credited names for the offline fallback.
			const companyId = parseGameCompanyId(query.company);
			const railStudio = gameSearchStudioById(companyId);
			// An empty query is the popular catalogue, the same list as the Popular chip.
			// A studio limits that list to games credited to that company.
			const page =
				companyId != null || facets.length > 0
					? ((await readIgdbStudioPage({
							studio: companyId != null ? { id: companyId } : null,
							facets,
							showAdultContent,
							limit,
							offset,
							search: q || undefined,
						})) ??
						(railStudio && facets.length === 0
							? await readLocalCataloguePage({
									slice: "popular",
									platform: "all",
									showAdultContent,
									limit,
									offset,
									search: q || undefined,
									studio: railStudio,
								})
							: { games: [], hasMore: false, nextOffset: offset }))
					: q
						? ((await readIgdbCataloguePage({
								slice: "popular",
								platform: "all",
								showAdultContent,
								limit,
								offset,
								search: q,
							})) ??
							(await readLocalCataloguePage({
								slice: "popular",
								platform: "all",
								showAdultContent,
								limit,
								offset,
								search: q,
							})))
						: ((await readIgdbCataloguePage({
								slice: "popular",
								platform: "all",
								showAdultContent,
								limit,
								offset,
							})) ??
							(await readLocalCataloguePage({
								slice: "popular",
								platform: "all",
								showAdultContent,
								limit,
								offset,
							})));
			return {
				results: rankGameMatches(q, page.games).map((row) =>
					buildGameSearchHit({
						igdbId: row.igdbId,
						title: row.title,
						coverUrl: row.coverUrl,
						nsfw: row.nsfw,
					}),
				),
				hasMore: page.hasMore,
				nextOffset: page.nextOffset,
			};
		},
		{
			query: t.Object({
				q: t.Optional(t.String()),
				limit: t.Optional(t.String()),
				offset: t.Optional(t.String()),
				/** IGDB company id from the Games studio rail. Unknown ids are ignored. */
				company: t.Optional(t.String()),
				/** `genre:Adventure`, `theme:…`, `engine:…` or `age:PEGI 18`; repeatable. */
				facet: t.Optional(t.Any()),
			}),
		},
	)
	.get("/steam/connect", async ({ user, request, query, status }) => {
		if (!user) return status(401, "Sign in");
		const origin = webAppOriginForSteamConnect(request);
		const nonce = createSteamConnectNonce();
		const target = parseSteamConnectReturn(query.return);
		const returnTo = buildSteamConnectCallbackUrl(origin, nonce, target);
		const redirectUrl = buildSteamOpenIdRedirectUrl({
			returnTo,
			realm: origin,
		});
		const cookieValue = `${user.id}.${nonce}`;
		return new Response(null, {
			status: 302,
			headers: {
				Location: redirectUrl,
				"Set-Cookie": serializeSteamConnectCookie(cookieValue),
			},
		});
	})
	.get("/steam/connect/callback", async ({ user, request, query, status }) => {
		if (!user) return status(401, "Sign in");
		const params: Record<string, string> = {};
		for (const [key, value] of Object.entries(query)) {
			if (!key.startsWith("openid.")) continue;
			if (typeof value === "string") params[key] = value;
		}
		const queryNonce =
			typeof query.nonce === "string" ? query.nonce.trim() : "";
		const target = parseSteamConnectReturn(query.return);
		const cookieNonce = readSteamConnectNonceFromCookieHeader(
			request.headers.get("cookie"),
			user.id,
		);
		if (!queryNonce || !cookieNonce || queryNonce !== cookieNonce) {
			return status(400, "Steam sign-in could not be verified");
		}
		const origin = webAppOriginForSteamConnect(request);
		const expectedReturnTo = buildSteamConnectCallbackUrl(
			origin,
			queryNonce,
			target,
		);
		if (
			!validateSteamOpenIdCallbackParams({
				params,
				expectedReturnTo,
				expectedNonce: queryNonce,
			})
		) {
			return status(400, "Steam sign-in could not be verified");
		}
		const steamId = await verifySteamOpenIdCallback(params);
		if (!steamId) {
			return status(400, "Steam sign-in could not be verified");
		}
		// One Steam account, one Sense account — Steam sign-in looks users up by
		// steam_id (unique index, migration 0057).
		const [linkedElsewhere] = await db
			.select({ userId: patronSteamConnection.userId })
			.from(patronSteamConnection)
			.where(
				and(
					eq(patronSteamConnection.steamId, steamId),
					ne(patronSteamConnection.userId, user.id),
				),
			)
			.limit(1);
		if (linkedElsewhere) {
			return new Response(null, {
				status: 302,
				headers: {
					Location: `${origin}${steamConnectSettingsPath(target)}?steam=already_linked`,
					"Set-Cookie": clearSteamConnectCookie(),
				},
			});
		}
		await db
			.insert(patronSteamConnection)
			.values({ userId: user.id, steamId })
			.onConflictDoUpdate({
				target: patronSteamConnection.userId,
				set: { steamId, connectedAt: new Date() },
			});
		return new Response(null, {
			status: 302,
			headers: {
				Location: `${origin}${steamConnectSettingsPath(target)}${target === "security" ? "?linked=steam" : ""}`,
				"Set-Cookie": clearSteamConnectCookie(),
			},
		});
	})
	.get("/steam/status", async ({ user, status }) => {
		if (!user) return status(401, "Sign in");
		const [conn] = await db
			.select({
				steamId: patronSteamConnection.steamId,
				lastSyncedAt: patronSteamConnection.lastSyncedAt,
				lastSyncSummary: patronSteamConnection.lastSyncSummary,
			})
			.from(patronSteamConnection)
			.where(eq(patronSteamConnection.userId, user.id))
			.limit(1);
		const diaryCandidateCount = conn?.steamId
			? (await loadSteamDiaryCandidates(user.id)).length
			: 0;
		return {
			connected: Boolean(conn?.steamId),
			lastSyncedAt: conn?.lastSyncedAt?.toISOString() ?? null,
			lastSync: readSteamSyncSummary(conn?.lastSyncSummary ?? null),
			diaryCandidateCount,
		};
	})
	.post(
		"/steam/sync",
		async ({ user, query, status }) => {
			if (!user) return status(401, "Sign in");
			const auto = query.auto === "1";
			const [conn] = await db
				.select({
					steamId: patronSteamConnection.steamId,
					lastSyncedAt: patronSteamConnection.lastSyncedAt,
					lastSyncSummary: patronSteamConnection.lastSyncSummary,
				})
				.from(patronSteamConnection)
				.where(eq(patronSteamConnection.userId, user.id))
				.limit(1);
			if (!conn?.steamId) {
				// The app-open check runs for everyone signed in — no Steam is not an error.
				if (auto) return { ok: true, connected: false, diaryCandidateCount: 0 };
				return status(409, "Connect Steam first");
			}
			const fresh =
				conn.lastSyncedAt != null &&
				Date.now() - conn.lastSyncedAt.getTime() < STEAM_AUTO_SYNC_MIN_AGE_MS;
			if (auto && fresh) {
				return {
					ok: true,
					connected: true,
					synced: false,
					lastSyncedAt: conn.lastSyncedAt?.toISOString() ?? null,
					lastSync: readSteamSyncSummary(conn.lastSyncSummary),
					diaryCandidateCount: (await loadSteamDiaryCandidates(user.id)).length,
				};
			}
			const limiterKey = auto
				? `games:steam-sync-auto:${user.id}`
				: `games:steam-sync:${user.id}`;
			if (!hit(limiterKey, { limit: 3, windowMs: 10 * 60_000 }).ok) {
				return status(429, "You synced recently — try again in a few minutes");
			}
			const summary = await runSteamSyncForPatron({
				userId: user.id,
				steamId: conn.steamId,
				resolveAppGames: resolveGamesForSteamApps,
			});
			const diaryCandidateCount = await refreshSteamDiaryCandidates(user.id);
			return {
				ok: true,
				connected: true,
				synced: true,
				lastSyncedAt: new Date().toISOString(),
				lastSync: summary,
				diaryCandidateCount,
			};
		},
		{ query: t.Object({ auto: t.Optional(t.String()) }) },
	)
	.get("/steam/diary", async ({ user, status }) => {
		if (!user) return status(401, "Sign in");
		return { candidates: await loadSteamDiaryCandidates(user.id) };
	})
	.post(
		"/steam/diary",
		async ({ user, body, status }) => {
			if (!user) return status(401, "Sign in");
			if (
				!hit(`games:steam-diary:${user.id}`, { limit: 10, windowMs: 60_000 }).ok
			) {
				return status(429, "Slow down");
			}
			if (body.items.length === 0 && body.skipIgdbIds.length === 0) {
				return status(400, "Nothing to save");
			}
			if (isPublicContentVisibility(body.visibility)) {
				try {
					assertEmailVerified(user);
				} catch (e) {
					if (e instanceof EmailVerificationRequiredError) {
						return status(403, emailVerificationRequiredBody());
					}
					throw e;
				}
			}
			const result = await importSteamDiaryEntries({
				userId: user.id,
				items: body.items,
				skipIgdbIds: body.skipIgdbIds,
				visibility: body.visibility,
			});
			return { ok: true, ...result };
		},
		{
			body: t.Object({
				visibility: visibilitySchema,
				items: t.Array(
					t.Object({
						igdbId: t.Integer(),
						status: t.Union([
							t.Literal("playing"),
							t.Literal("finished"),
							t.Literal("dropped"),
						]),
					}),
					{ maxItems: 200 },
				),
				skipIgdbIds: t.Array(t.Integer(), { maxItems: 200 }),
			}),
		},
	)
	.get(
		"/:id",
		async ({ params, user, status }) => {
			const igdbId = Number.parseInt(params.id, 10);
			if (!Number.isFinite(igdbId)) return status(404, "Not found");

			let [row] = await db
				.select()
				.from(game)
				.where(eq(game.igdbId, igdbId))
				.limit(1);

			const needsIgdb =
				!row ||
				(row.lastSyncedAt && isStale(row.lastSyncedAt, GAME_SYNC_MAX_AGE_MS));
			if (needsIgdb) {
				const payload = await fetchIgdbGameById(igdbId);
				if (!payload) {
					if (!row) return status(404, "Not found");
				} else {
					const upserted = await upsertGameFromIgdb(payload);
					if (!row && !upserted) return status(404, "Not found");
					[row] = await db
						.select()
						.from(game)
						.where(eq(game.igdbId, igdbId))
						.limit(1);
				}
			}

			if (!row) return status(404, "Not found");

			const preferences = user?.id
				? await loadPatronPreferences(user.id)
				: null;
			/* Game stores use their own region pref, not the streaming watch region. */
			const storeRegion = readGameStoreRegionPref(preferences);

			let detailPayload = (row.detailPayload ?? {}) as GameDetailPayload;
			// Hours come from game_time_to_beats the first time a title is opened.
			if (!detailPayload.timeToBeat && igdbClientConfigured()) {
				const beat = await fetchIgdbTimeToBeat(row.igdbId);
				const hours = beat
					? mapIgdbGame({
							id: row.igdbId,
							name: row.title,
							time_to_beat: beat,
						}).detailPayload.timeToBeat
					: undefined;
				if (hours) {
					detailPayload = { ...detailPayload, timeToBeat: hours };
					await db
						.update(game)
						.set({ detailPayload })
						.where(eq(game.igdbId, row.igdbId));
				}
			}
			// Rows synced before platform logos or genres omit those keys.
			// A full refresh waits 7 days, so backfill once.
			if (
				(detailPayload.platformLogos == null ||
					detailPayload.genres == null ||
					detailPayload.isErotic == null ||
					// Studios stored before company ids could not open their sheet.
					(detailPayload.studios ?? []).some((studio) => studio.id == null)) &&
				igdbClientConfigured()
			) {
				const payload = await fetchIgdbGameById(row.igdbId);
				if (payload) {
					const built = buildDetailPayloadFromIgdb(payload);
					detailPayload = {
						...detailPayload,
						platformLogos:
							built.platformLogos ?? detailPayload.platformLogos ?? [],
						genres: built.genres ?? [],
						studios: built.studios ?? [],
						isErotic: built.isErotic ?? false,
					};
					await db
						.update(game)
						.set({ detailPayload })
						.where(eq(game.igdbId, row.igdbId));
				}
			}
			if (
				(row.adultsOnly || detailPayload.isErotic === true) &&
				!(await getShowAdultContentForUser(user?.id))
			) {
				return buildAdultBlockedGamePayload(row.igdbId, row.title);
			}
			if (
				row.steamAppId == null &&
				(row.platforms ?? []).includes("pc") &&
				detailPayload.steamLookupDone !== true &&
				igdbClientConfigured()
			) {
				const found = await findSteamAppIdViaRelatedGames(row.igdbId);
				detailPayload = { ...detailPayload, steamLookupDone: true };
				await db
					.update(game)
					.set({
						detailPayload,
						...(found != null ? { steamAppId: found } : {}),
					})
					.where(eq(game.igdbId, row.igdbId));
				if (found != null) row = { ...row, steamAppId: found };
			}
			// IGDB sometimes links a game's Steam demo — use the full game instead.
			if (row.steamAppId != null && detailPayload.steamAppChecked !== true) {
				const fullGameId = await steamFullGameIdForDemo(row.steamAppId);
				detailPayload = {
					...detailPayload,
					steamAppChecked: true,
					...(fullGameId != null ? { titleLogoUrl: undefined } : {}),
				};
				await db
					.update(game)
					.set({
						detailPayload,
						...(fullGameId != null
							? { steamAppId: fullGameId, pricePayload: {} }
							: {}),
					})
					.where(eq(game.igdbId, row.igdbId));
				if (fullGameId != null) {
					row = { ...row, steamAppId: fullGameId, pricePayload: {} };
				}
			}
			// Title logo from IGDB artworks, looked up once per game. Steam's logo,
			// then the title text, are the fallbacks.
			if (detailPayload.igdbLogoChecked !== true && igdbClientConfigured()) {
				const logoRows = (await postIgdb(
					"games",
					`fields ${IGDB_TITLE_LOGO_FIELDS}; where id = ${row.igdbId};`,
				)) as { artworks?: IgdbArtworkRow[] }[] | null;
				// `null` means the request failed — try again on a later visit.
				if (logoRows) {
					detailPayload = {
						...detailPayload,
						igdbLogoChecked: true,
						igdbTitleLogoUrl: pickIgdbTitleLogoUrl(logoRows[0]?.artworks),
					};
					await db
						.update(game)
						.set({ detailPayload })
						.where(eq(game.igdbId, row.igdbId));
				}
			}
			if (
				row.steamAppId != null &&
				detailPayload.titleLogoUrl === undefined &&
				detailPayload.igdbTitleLogoUrl == null
			) {
				const titleLogoUrl = await findSteamTitleLogoUrl(row.steamAppId);
				detailPayload = { ...detailPayload, titleLogoUrl };
				await db
					.update(game)
					.set({ detailPayload })
					.where(eq(game.igdbId, row.igdbId));
			}
			const storedPrice = (row.pricePayload ?? {}) as GamePricePayload;
			const cachedRegion = readCachedGamePriceRegion(storedPrice);
			const needsPriceRefresh = shouldRefreshGameSteamPrice({
				steamAppId: row.steamAppId,
				watchRegion: storeRegion,
				cachedRegion,
				priceSyncedAt: row.priceSyncedAt,
			});
			let refreshedPrice: GamePricePayload | null = null;
			if (needsPriceRefresh && row.steamAppId != null && storeRegion != null) {
				refreshedPrice = await refreshSteamPrice(
					row.igdbId,
					row.steamAppId,
					storeRegion,
					detailPayload,
				);
			}
			let pricePayload = resolveGamePricePayloadAfterRefresh(
				storedPrice,
				storeRegion,
				refreshedPrice,
				needsPriceRefresh,
			);
			// Requirements and DLC are the same everywhere: fetch them once even when
			// no store region is set (or the cache predates per-OS requirements).
			// The price stays hidden unless it matches the viewer's store region.
			if (
				refreshedPrice == null &&
				row.steamAppId != null &&
				storedPrice.requirementsByPlatform === undefined
			) {
				const regionFree = await refreshSteamPrice(
					row.igdbId,
					row.steamAppId,
					storeRegion ?? cachedRegion ?? "us",
					detailPayload,
				);
				if (regionFree) {
					pricePayload = pricePayloadForWatchRegion(regionFree, storeRegion);
				} else {
					// Steam had nothing (delisted, region-locked) — don't ask on every view.
					await db
						.update(game)
						.set({
							pricePayload: { ...storedPrice, requirementsByPlatform: {} },
						})
						.where(eq(game.igdbId, row.igdbId));
				}
			}

			const logs = await db
				.select({
					visibility: log.visibility,
					rating: log.rating,
					gameStatus: log.gameStatus,
					gameHours: log.gameHours,
				})
				.from(log)
				.where(and(eq(log.gameId, igdbId), isNull(log.removedAt)));

			const community = {
				...gameCommunityScore(logs),
				...gameCommunityPlay(logs),
			};
			const groups = platformGroupsFromStored(row.platforms ?? []);
			const storeNames =
				detailPayload.storeNames ?? storeNamesForGroups(groups, row.steamAppId);

			const priceText =
				storeRegion != null && pricePayload.price
					? formatPrice(pricePayload.price)
					: null;
			const discountPercent = pricePayload.price?.discountPercent ?? null;
			/* One row per store, so only IsThereAnyDeal feeds the list. The GG.deals API
			   returns just aggregate "official stores" / "keyshops" lows linking to its
			   own page, never a per-store price or store URL. */
			const shopDeals = await loadItadGameOffers({
				title: row.title,
				steamAppId: row.steamAppId,
				country: storeRegion,
			});
			const storeOffers: GameStoreOffer[] = resolveGameStoreOffers({
				deals: shopDeals,
				storeNames,
				platformLogos: detailPayload.platformLogos ?? [],
				steamPriceText: priceText,
				steamDiscountPercent: discountPercent,
			});

			let viewerLog: {
				id: string;
				rating: number | null;
				gameStatus: string | null;
				gameHours: string | null;
				gamePlatform: string | null;
				watchedAt: string;
				visibility: string;
			} | null = null;
			if (user?.id) {
				const [ownLog] = await db
					.select({
						id: log.id,
						rating: log.rating,
						gameStatus: log.gameStatus,
						gameHours: log.gameHours,
						gamePlatform: log.gamePlatform,
						watchedAt: log.watchedAt,
						visibility: log.visibility,
					})
					.from(log)
					.where(
						and(
							eq(log.userId, user.id),
							eq(log.gameId, igdbId),
							isNull(log.removedAt),
						),
					)
					.limit(1);
				if (ownLog?.watchedAt) {
					viewerLog = {
						id: ownLog.id,
						rating: ownLog.rating,
						gameStatus: ownLog.gameStatus,
						gameHours: ownLog.gameHours,
						gamePlatform: ownLog.gamePlatform,
						watchedAt: ownLog.watchedAt.toISOString(),
						visibility: ownLog.visibility,
					};
				}
			}

			let viewerWishlist = false;
			if (user?.id) {
				const [wish] = await db
					.select({ gameId: gameWishlist.gameId })
					.from(gameWishlist)
					.where(
						and(
							eq(gameWishlist.userId, user.id),
							eq(gameWishlist.gameId, igdbId),
						),
					)
					.limit(1);
				viewerWishlist = wish != null;
			}

			return {
				igdbId: row.igdbId,
				title: row.title,
				year: row.year,
				steamAppId: row.steamAppId,
				titleLogoUrl:
					detailPayload.igdbTitleLogoUrl ?? detailPayload.titleLogoUrl ?? null,
				summary: row.summary,
				coverUrl: row.coverUrl,
				releaseDate: row.releaseDate?.toISOString() ?? null,
				platforms: groups,
				developer: row.developer,
				publisher: row.publisher,
				about: {
					summary: row.summary,
					developer: row.developer,
					publisher: row.publisher,
					releaseDate: row.releaseDate?.toISOString() ?? null,
					platforms: groups,
					platformLogos: detailPayload.platformLogos ?? [],
					genres: detailPayload.genres ?? [],
					studios: detailPayload.studios ?? [],
					timeToBeat: detailPayload.timeToBeat,
					screenshots: detailPayload.screenshots,
					trailerUrl: detailPayload.trailerUrl,
				},
				whereToPlay: {
					storeNames,
					priceText,
					discountPercent,
					needsStoreRegion: storeRegion == null && row.steamAppId != null,
				},
				whereToBuy: {
					offers: storeOffers,
				},
				community,
				details: {
					requirements: pricePayload.requirements ?? null,
					requirementsByPlatform: pricePayload.requirementsByPlatform ?? null,
					dlc: pricePayload.dlc ?? [],
					achievements: pricePayload.achievements ?? [],
				},
				attribution: "Game data from IGDB",
				viewerLog,
				viewerWishlist,
			};
		},
		{ params: t.Object({ id: t.String() }) },
	)
	/**
	 * Info-tab extras: game modes, critic scores, facts, series, DLC and similar games.
	 * Shared by everyone and cached a day; loaded after the page paints.
	 */
	.get(
		"/:id/extras",
		async ({ params, status }) => {
			const igdbId = Number.parseInt(params.id, 10);
			if (!Number.isFinite(igdbId)) return status(404, "Not found");
			const [row] = await db
				.select({ steamAppId: game.steamAppId })
				.from(game)
				.where(eq(game.igdbId, igdbId))
				.limit(1);
			if (!row) return status(404, "Not found");
			const extras = await fetchGameDetailExtras({
				igdbId,
				steamAppId: row.steamAppId,
				igdb: postIgdb,
			});
			if (!extras) return status(503, "Game details are unavailable right now");
			return extras;
		},
		{ params: t.Object({ id: t.String() }) },
	)
	/** Awards on their own: Wikidata takes seconds, the other extras do not. */
	.get(
		"/:id/awards",
		async ({ params, status }) => {
			const igdbId = Number.parseInt(params.id, 10);
			if (!Number.isFinite(igdbId)) return status(404, "Not found");
			const [row] = await db
				.select({ steamAppId: game.steamAppId })
				.from(game)
				.where(eq(game.igdbId, igdbId))
				.limit(1);
			if (!row) return status(404, "Not found");
			const awards = await fetchGameAwards({
				igdbId,
				steamAppId: row.steamAppId,
				igdb: postIgdb,
			});
			if (!awards) return status(503, "Awards are unavailable right now");
			return { awards };
		},
		{ params: t.Object({ id: t.String() }) },
	)
	/** Today pick for the /games hero, from the patron game logs. */
	.get("/for-you", async ({ user }) => {
		if (!user) return { picks: [] };
		return { picks: await fetchGamesForYouToday(user.id, postIgdb) };
	})
	/** Games the patron marked Playing, for the /games Playing row. */
	.get("/me/playing", async ({ user }) => {
		if (!user) return { games: [] };
		return { games: await fetchGamesPlaying(user.id, postIgdb) };
	})
	/** Trailers, gameplay clips and screenshots — cached a day, loaded after paint. */
	.get(
		"/:id/media",
		async ({ params, query, status }) => {
			const igdbId = Number.parseInt(params.id, 10);
			if (!Number.isFinite(igdbId)) return status(404, "Not found");
			const [row] = await db
				.select({ steamAppId: game.steamAppId })
				.from(game)
				.where(eq(game.igdbId, igdbId))
				.limit(1);
			// Suggested games (the /games hero) are often not stored yet; they pass the Steam id IGDB gave.
			const steamHint = query.steam ? Number.parseInt(query.steam, 10) : null;
			const steamAppId =
				row?.steamAppId ??
				(steamHint != null && Number.isInteger(steamHint) && steamHint > 0
					? steamHint
					: null);
			if (!row && steamAppId == null) return status(404, "Not found");
			const media = await fetchGameMedia({
				igdbId,
				steamAppId,
				igdb: postIgdb,
			});
			if (!media) return status(503, "Game media is unavailable right now");
			return media;
		},
		{
			params: t.Object({ id: t.String() }),
			query: t.Object({
				steam: t.Optional(t.String({ pattern: "^[0-9]{1,10}$" })),
			}),
		},
	)
	/** Cast (who plays whom) and crew — Wikidata + IGDB characters, cached a day. */
	.get(
		"/:id/credits",
		async ({ params, status }) => {
			const igdbId = Number.parseInt(params.id, 10);
			if (!Number.isFinite(igdbId)) return status(404, "Not found");
			const [row] = await db
				.select({ steamAppId: game.steamAppId })
				.from(game)
				.where(eq(game.igdbId, igdbId))
				.limit(1);
			if (!row) return status(404, "Not found");
			const credits = await fetchGameCredits({
				igdbId,
				steamAppId: row.steamAppId,
				igdb: postIgdb,
			});
			if (!credits)
				return status(503, "Game credits are unavailable right now");
			return credits;
		},
		{ params: t.Object({ id: t.String() }) },
	)
	/** People the viewer follows who logged this game, with what they thought. */
	.get(
		"/:id/friends",
		async ({ params, user: currentUser }) => {
			const igdbId = Number.parseInt(params.id, 10);
			if (!Number.isFinite(igdbId) || !currentUser) {
				return { entries: [], total: 0 };
			}
			return fetchFriendsWhoPlayedGame(currentUser.id, igdbId);
		},
		{ params: t.Object({ id: t.String() }) },
	)
	/** Games credited to one IGDB company — the studio sheet on game pages. */
	.get(
		"/companies/:companyId/games",
		async ({ params, query, user, status }) => {
			const companyId = Number.parseInt(params.companyId, 10);
			if (!Number.isInteger(companyId) || companyId <= 0) {
				return status(404, "Not found");
			}
			const limit = Math.min(Math.max(1, Number(query.limit ?? 24) || 24), 40);
			const offset = parseOffsetParam(query.offset);
			const showAdultContent = await getShowAdultContentForUser(user?.id);
			const page = await readIgdbStudioPage({
				studio: { id: companyId },
				showAdultContent,
				limit,
				offset,
			});
			return page ?? { games: [], hasMore: false, nextOffset: offset };
		},
		{
			params: t.Object({ companyId: t.String() }),
			query: t.Object({
				limit: t.Optional(t.String()),
				offset: t.Optional(t.String()),
			}),
		},
	)
	/**
	 * Steam achievements for the Achievements tab: the full list with global
	 * unlock rates, plus the viewer's unlocks when their Steam is connected.
	 */
	.get(
		"/:id/achievements",
		async ({ params, user: currentUser, status }) => {
			const igdbId = Number.parseInt(params.id, 10);
			if (!Number.isFinite(igdbId)) return status(404, "Not found");
			const [gameRow] = await db
				.select({ steamAppId: game.steamAppId })
				.from(game)
				.where(eq(game.igdbId, igdbId))
				.limit(1);
			if (!gameRow) return status(404, "Not found");
			const appId = gameRow.steamAppId;
			if (appId == null) {
				return buildGameAchievementsPayload({
					definitions: [],
					viewerState: currentUser ? "unavailable" : "signed_out",
					unlocked: null,
				});
			}
			const definitions = await fetchSteamAchievementDefinitions(appId);
			if (!currentUser) {
				return buildGameAchievementsPayload({
					definitions,
					viewerState: "signed_out",
					unlocked: null,
				});
			}
			if (
				!hit(`games:achievements:${currentUser.id}`, {
					limit: 60,
					windowMs: 60_000,
				}).ok
			) {
				return status(429, "Slow down");
			}
			const [conn] = await db
				.select({ steamId: patronSteamConnection.steamId })
				.from(patronSteamConnection)
				.where(eq(patronSteamConnection.userId, currentUser.id))
				.limit(1);
			if (!conn?.steamId || !definitions?.length) {
				return buildGameAchievementsPayload({
					definitions,
					viewerState: conn?.steamId ? "unavailable" : "not_connected",
					unlocked: null,
				});
			}
			const player = await fetchSteamPlayerAchievements(conn.steamId, appId);
			let viewerState: GameAchievementViewerState = "unavailable";
			if (player.kind === "ok") viewerState = "ok";
			else if (player.kind === "no_stats") viewerState = "not_owned";
			else if (player.kind === "forbidden") {
				// Steam says "not public" for unowned games too — the synced library tells them apart.
				const [owned] = await db
					.select({ steamAppId: patronSteamLibrary.steamAppId })
					.from(patronSteamLibrary)
					.where(
						and(
							eq(patronSteamLibrary.userId, currentUser.id),
							eq(patronSteamLibrary.steamAppId, appId),
						),
					)
					.limit(1);
				viewerState = owned ? "private" : "not_owned";
			}
			return buildGameAchievementsPayload({
				definitions,
				viewerState,
				unlocked: player.kind === "ok" ? player.unlocked : null,
			});
		},
		{ params: t.Object({ id: t.String() }) },
	)
	/** Latest rated/favorited logs from patrons the viewer follows (game hero circle). */
	.get(
		"/:id/following-ratings",
		async ({ params, user: currentUser }) => {
			const igdbId = Number.parseInt(params.id, 10);
			if (!Number.isFinite(igdbId) || !currentUser) {
				return { entries: [], moreCount: 0 };
			}
			return fetchFollowingRatingsForGame(currentUser.id, igdbId);
		},
		{ params: t.Object({ id: t.String() }) },
	)
	.get(
		"/:id/reviews",
		async ({ params, user: currentUser }) => {
			const igdbId = Number.parseInt(params.id, 10);
			if (!Number.isFinite(igdbId)) return [];
			const rows = await db
				.select({
					review,
					handle: profile.handle,
					displayName: profile.displayName,
					image: user.image,
					preferences: profile.preferences,
				})
				.from(review)
				.leftJoin(profile, eq(review.userId, profile.userId))
				.leftJoin(user, eq(review.userId, user.id))
				.where(
					and(
						eq(review.gameId, igdbId),
						isNull(review.removedAt),
						contentVisibilityWhere(
							currentUser?.id ?? null,
							review.userId,
							review.visibility,
						),
					),
				)
				.orderBy(desc(review.likesCount), desc(review.publishedAt))
				.limit(20);
			const userIds = rows.map((row) => row.review.userId);
			const badgeMaps = await fetchPatronAvatarBadgeMaps(userIds);
			return rows.map(
				({ review: row, handle, displayName, image, preferences }) => ({
					...row,
					publishedAt: row.publishedAt?.toISOString() ?? null,
					author:
						handle && displayName
							? {
									handle,
									displayName,
									image: image ?? null,
									avatarIsAnimated: readAvatarIsAnimatedPref(
										preferences as Record<string, unknown> | null,
									),
									...patronAvatarBadgeFields(row.userId, badgeMaps),
								}
							: null,
				}),
			);
		},
		{ params: t.Object({ id: t.String() }) },
	)
	.get(
		"/:id/lists",
		async ({ params }) => {
			const igdbId = Number.parseInt(params.id, 10);
			if (!Number.isFinite(igdbId)) return [];
			const rows = await db
				.select({ list, ownerHandle: profile.handle })
				.from(listItem)
				.innerJoin(list, eq(listItem.listId, list.id))
				.innerJoin(profile, eq(list.userId, profile.userId))
				.where(
					and(
						eq(listItem.gameId, igdbId),
						eq(list.kind, "games"),
						eq(list.isPublic, true),
						isNull(list.removedAt),
					),
				)
				.orderBy(desc(list.likesCount), desc(list.updatedAt))
				.limit(24);
			return withCoverPosterPaths(
				rows.map((r) => ({ ...r.list, ownerHandle: r.ownerHandle })),
			);
		},
		{ params: t.Object({ id: t.String() }) },
	)
	.post(
		"/:id/reviews/publish-steam",
		async ({ params, user, status }) => {
			if (!user) return status(401, "Sign in");
			const igdbId = Number.parseInt(params.id, 10);
			if (!Number.isFinite(igdbId)) return status(404, "Not found");
			const [conn] = await db
				.select({ steamId: patronSteamConnection.steamId })
				.from(patronSteamConnection)
				.where(eq(patronSteamConnection.userId, user.id))
				.limit(1);
			if (!conn) return status(400, "Connect Steam first");
			const [gameRow] = await db
				.select({
					steamAppId: game.steamAppId,
					defaultVisibility: profile.defaultVisibility,
				})
				.from(game)
				.leftJoin(profile, eq(profile.userId, user.id))
				.where(eq(game.igdbId, igdbId))
				.limit(1);
			if (!gameRow) return status(404, "Not found");
			const visibility = gameRow.defaultVisibility ?? "public";
			if (gameRow.steamAppId == null) {
				return {
					ok: true,
					inserted: false,
					steamSync: false,
					note: "No Steam review to bring over",
				};
			}
			try {
				const mapped = await fetchPatronSteamReviewForApp(
					conn.steamId,
					gameRow.steamAppId,
				);
				if (!mapped) {
					await applySteamReviewDeletionForPatronGame({
						userId: user.id,
						gameId: igdbId,
					});
					const synced = await findSyncedGameReviewForPatron({
						userId: user.id,
						gameId: igdbId,
					});
					return {
						ok: true,
						inserted: false,
						steamSync: synced?.steamSync ?? false,
						note: "No Steam review to bring over",
					};
				}
				const existing = await findReviewBySteamRecommendationId(
					mapped.recommendationId,
				);
				const outcome = await upsertPatronGameReviewFromSteam({
					userId: user.id,
					gameId: igdbId,
					mapped,
					visibility,
				});
				return {
					ok: true,
					inserted: outcome.inserted,
					steamSync: existing?.steamSync ?? outcome.inserted,
				};
			} catch {
				return {
					ok: false,
					inserted: false,
					steamSync: false,
					note: "Steam review was not brought over",
				};
			}
		},
		{ params: t.Object({ id: t.String() }) },
	);
