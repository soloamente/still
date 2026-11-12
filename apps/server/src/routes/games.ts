import { db, game, log } from "@still/db";
import { and, eq, isNull } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { context } from "../context";
import { getShowAdultContentForUser } from "../lib/adult-content-user-pref";
import { type GameCatalogueSlice, sortGames } from "../lib/game-catalogue";
import { gameCommunityScore } from "../lib/game-community-score";
import { type IgdbGamePayload, mapIgdbGame } from "../lib/game-igdb-map";
import {
	type GamePlatformGroup,
	type GamePlatformPill,
	matchesPlatformPill,
} from "../lib/game-platform";
import {
	mapSteamAppDetails,
	resolveGameTrailerUrl,
	type SteamAppDetailsPayload,
} from "../lib/game-steam-map";
import { loadPatronPreferences } from "../lib/patron-preferences";
import { readCatalogWatchRegionPrefOrNull } from "../lib/watchlist-streaming-alerts";

type IgdbGameFetchPayload = IgdbGamePayload & {
	external_games?: readonly {
		category?: number | null;
		uid?: string | null;
	}[];
	screenshots?: readonly { image_id?: string | null }[];
	videos?: readonly { video_id?: string | null }[];
};

const GAME_SYNC_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const PRICE_SYNC_MAX_AGE_MS = 60 * 60 * 1000;
const IGDB_GAME_FIELDS = [
	"name",
	"summary",
	"cover.image_id",
	"first_release_date",
	"platforms.platform.id",
	"platforms.platform.platform_family.name",
	"involved_companies.company.name",
	"involved_companies.developer",
	"involved_companies.publisher",
	"age_ratings.rating_category.rating",
	"age_ratings.organization.name",
	"popularity",
	"time_to_beat.hastily",
	"time_to_beat.normally",
	"time_to_beat.completely",
	"screenshots.image_id",
	"videos.video_id",
	"external_games.category",
	"external_games.uid",
	"version_parent",
].join(",");

type GameGridRow = {
	igdbId: number;
	title: string;
	year: number | null;
	coverUrl: string | null;
	releaseDate: Date | null;
	popularity: number | null;
	platforms: string[];
	adultsOnly: boolean;
};

type GameDetailPayload = {
	timeToBeat?: {
		mainStory?: number;
		mainAndExtras?: number;
		completionist?: number;
	};
	screenshots?: string[];
	trailerUrl?: string | null;
	storeNames?: string[];
};

type GamePricePayload = {
	price?: {
		currency: string;
		initialCents: number;
		finalCents: number;
		discountPercent: number;
	};
	requirements?: { minimum?: string; recommended?: string } | null;
	dlc?: string[];
	achievements?: {
		name: string;
		description: string;
		icon: string;
	}[];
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
}

async function fetchIgdbGameById(
	igdbId: number,
): Promise<IgdbGameFetchPayload | null> {
	const token = await getIgdbAccessToken();
	if (!token) return null;
	const clientId = process.env.TWITCH_CLIENT_ID?.trim() ?? "";
	const res = await fetch("https://api.igdb.com/v4/games", {
		method: "POST",
		headers: {
			"Client-ID": clientId,
			Authorization: `Bearer ${token}`,
			"Content-Type": "text/plain",
		},
		body: `fields ${IGDB_GAME_FIELDS}; where id = ${igdbId};`,
	});
	if (!res.ok) return null;
	const rows = (await res.json()) as IgdbGameFetchPayload[];
	return rows[0] ?? null;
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
		(id) =>
			`https://images.igdb.com/igdb/image/upload/t_screenshot_huge/${id}.jpg`,
	);
}

function resolveSteamAppId(payload: IgdbGameFetchPayload): number | null {
	for (const entry of payload.external_games ?? []) {
		if (entry.category === 1 && entry.uid) {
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
	};
}

async function fetchSteamAppDetails(
	steamAppId: number,
	region: string,
): Promise<SteamAppDetailsPayload | null> {
	const url = new URL("https://store.steampowered.com/api/appdetails");
	url.searchParams.set("appids", String(steamAppId));
	url.searchParams.set("cc", region.toLowerCase());
	const res = await fetch(url, { headers: { Accept: "application/json" } });
	if (!res.ok) return null;
	const json = (await res.json()) as Record<
		string,
		{ success?: boolean; data?: SteamAppDetailsPayload }
	>;
	const entry = json[String(steamAppId)];
	if (!entry?.success || !entry.data) return null;
	return entry.data;
}

async function upsertGameFromIgdb(
	payload: IgdbGameFetchPayload,
): Promise<GameGridRow | null> {
	const mapped = mapIgdbGame(payload);
	if (!mapped.columns.browseable) return null;
	const steamAppId = resolveSteamAppId(payload);
	const detailPayload = buildDetailPayloadFromIgdb(payload);
	const releaseDate = mapped.columns.releaseDate
		? new Date(mapped.columns.releaseDate)
		: null;
	const now = new Date();
	await db
		.insert(game)
		.values({
			igdbId: mapped.columns.igdbId,
			title: mapped.columns.title,
			year: mapped.columns.year,
			summary: mapped.columns.summary,
			coverUrl: mapped.columns.coverUrl,
			releaseDate,
			popularity: mapped.columns.popularity,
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
				popularity: mapped.columns.popularity,
				platforms: mapped.columns.platforms,
				developer: mapped.columns.developer,
				publisher: mapped.columns.publisher,
				steamAppId,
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
		popularity: mapped.columns.popularity,
		platforms: mapped.columns.platforms,
		adultsOnly: mapped.columns.adultsOnly,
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
		...(mapped.price ? { price: mapped.price } : {}),
		requirements: mapped.requirements,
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
	};
}

export const gamesRoute = new Elysia({ prefix: "/api/games", tags: ["games"] })
	.use(context)
	.get(
		"/",
		async ({ query, user }) => {
			const slice = (query.slice ?? "popular") as GameCatalogueSlice;
			const platform = (query.platform ?? "all") as GamePlatformPill;
			const showAdultContent = await getShowAdultContentForUser(user?.id);
			const rows = await db
				.select({
					igdbId: game.igdbId,
					title: game.title,
					year: game.year,
					coverUrl: game.coverUrl,
					releaseDate: game.releaseDate,
					popularity: game.popularity,
					platforms: game.platforms,
					adultsOnly: game.adultsOnly,
				})
				.from(game);
			const filtered = rows.filter((row) => {
				if (!showAdultContent && row.adultsOnly) return false;
				const groups = platformGroupsFromStored(row.platforms ?? []);
				return matchesPlatformPill(groups, platform);
			});
			const catalogueRows = filtered.map((row) => ({
				igdbId: row.igdbId,
				popularity: row.popularity ?? 0,
				releaseDate: row.releaseDate?.toISOString() ?? null,
			}));
			const sorted = sortGames(slice, catalogueRows, new Date());
			const byId = new Map(filtered.map((row) => [row.igdbId, row]));
			const games = sorted
				.map((entry) => byId.get(entry.igdbId))
				.filter((row): row is (typeof filtered)[number] => row != null)
				.map(serializeGridRow);
			return { games, slice, platform };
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
			const watchRegion = readCatalogWatchRegionPrefOrNull(preferences);

			const detailPayload = (row.detailPayload ?? {}) as GameDetailPayload;
			let pricePayload = (row.pricePayload ?? {}) as GamePricePayload;

			const priceStale =
				row.steamAppId != null &&
				(!row.priceSyncedAt ||
					isStale(row.priceSyncedAt, PRICE_SYNC_MAX_AGE_MS));
			if (priceStale && row.steamAppId != null && watchRegion != null) {
				const refreshed = await refreshSteamPrice(
					row.igdbId,
					row.steamAppId,
					watchRegion,
					detailPayload,
				);
				if (refreshed) pricePayload = refreshed;
				else pricePayload = {};
			}

			const logs = await db
				.select({ visibility: log.visibility, rating: log.rating })
				.from(log)
				.where(and(eq(log.gameId, igdbId), isNull(log.removedAt)));

			const community = gameCommunityScore(logs);
			const groups = platformGroupsFromStored(row.platforms ?? []);
			const storeNames =
				detailPayload.storeNames ?? storeNamesForGroups(groups, row.steamAppId);

			const priceText =
				watchRegion != null && pricePayload.price
					? formatPrice(pricePayload.price)
					: null;

			return {
				igdbId: row.igdbId,
				title: row.title,
				year: row.year,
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
					timeToBeat: detailPayload.timeToBeat,
					screenshots: detailPayload.screenshots,
					trailerUrl: detailPayload.trailerUrl,
				},
				whereToPlay: {
					storeNames,
					priceText,
					discountPercent: pricePayload.price?.discountPercent ?? null,
					needsWatchRegion: watchRegion == null && row.steamAppId != null,
				},
				community,
				details: {
					requirements: pricePayload.requirements ?? null,
					dlc: pricePayload.dlc ?? [],
					achievements: pricePayload.achievements ?? [],
				},
				attribution: "Game data from IGDB",
			};
		},
		{ params: t.Object({ id: t.String() }) },
	);
