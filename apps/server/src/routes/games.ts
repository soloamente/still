import {
	db,
	game,
	list,
	listItem,
	log,
	patronSteamConnection,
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
	type SQL,
	sql,
} from "drizzle-orm";
import { Elysia, t } from "elysia";
import { context } from "../context";
import { getShowAdultContentForUser } from "../lib/adult-content-user-pref";
import { contentVisibilityWhere } from "../lib/content-visibility";
import type { GameCatalogueSlice } from "../lib/game-catalogue";
import { gameCommunityScore } from "../lib/game-community-score";
import { type IgdbGamePayload, mapIgdbGame } from "../lib/game-igdb-map";
import type { GamePlatformGroup, GamePlatformPill } from "../lib/game-platform";
import {
	parseGameCatalogueLimit,
	readCachedGamePriceRegion,
	resolveGamePricePayloadAfterRefresh,
	type StoredGamePricePayload,
	shouldRefreshGameSteamPrice,
} from "../lib/game-price-cache";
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
	readSteamConnectNonceFromCookieHeader,
	serializeSteamConnectCookie,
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
import { withCoverPosterPaths } from "../lib/list-cover-posters";
import {
	fetchPatronAvatarBadgeMaps,
	patronAvatarBadgeFields,
} from "../lib/patron-avatar-badge";
import { loadPatronPreferences } from "../lib/patron-preferences";
import { readAvatarIsAnimatedPref } from "../lib/profile-media";
import { buildGameSearchHit } from "../lib/search-catalog-results";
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

async function fetchIgdbGameById(
	igdbId: number,
): Promise<IgdbGameFetchPayload | null> {
	try {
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
		region: region.toLowerCase(),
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

function buildCatalogueWhere(input: {
	showAdultContent: boolean;
	platform: GamePlatformPill;
	slice: GameCatalogueSlice;
	now: Date;
}): SQL | undefined {
	const parts: SQL[] = [];
	if (!input.showAdultContent) {
		parts.push(eq(game.adultsOnly, false));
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

export const gamesRoute = new Elysia({ prefix: "/api/games", tags: ["games"] })
	.use(context)
	.get(
		"/",
		async ({ query, user }) => {
			const slice = (query.slice ?? "popular") as GameCatalogueSlice;
			const platform = (query.platform ?? "all") as GamePlatformPill;
			const limit = parseGameCatalogueLimit(query.limit);
			const showAdultContent = await getShowAdultContentForUser(user?.id);
			const now = new Date();
			const where = buildCatalogueWhere({
				showAdultContent,
				platform,
				slice,
				now,
			});
			const orderBy = catalogueOrderBy(slice);
			const baseQuery = db
				.select({
					igdbId: game.igdbId,
					title: game.title,
					year: game.year,
					coverUrl: game.coverUrl,
					releaseDate: game.releaseDate,
				})
				.from(game)
				.orderBy(...orderBy)
				.limit(limit);
			const rows = where ? await baseQuery.where(where) : await baseQuery;
			return {
				games: rows.map((row) => serializeGridRow(row as GameGridRow)),
				slice,
				platform,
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
			}),
		},
	)
	.get(
		"/search",
		async ({ query }) => {
			const q = (query.q ?? "").trim();
			const limit = Math.min(Number(query.limit ?? 20), 40);
			const rows = q
				? await db
						.select({
							igdbId: game.igdbId,
							title: game.title,
							coverUrl: game.coverUrl,
						})
						.from(game)
						.where(ilike(game.title, `%${q}%`))
						.orderBy(desc(game.popularity))
						.limit(limit)
				: await db
						.select({
							igdbId: game.igdbId,
							title: game.title,
							coverUrl: game.coverUrl,
						})
						.from(game)
						.orderBy(desc(game.popularity))
						.limit(limit);
			return { results: rows.map((row) => buildGameSearchHit(row)) };
		},
		{
			query: t.Object({
				q: t.Optional(t.String()),
				limit: t.Optional(t.String()),
			}),
		},
	)
	.get("/steam/connect", async ({ user, request, status }) => {
		if (!user) return status(401, "Sign in");
		const origin = webAppOriginForSteamConnect(request);
		const nonce = createSteamConnectNonce();
		const returnTo = buildSteamConnectCallbackUrl(origin, nonce);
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
		const cookieNonce = readSteamConnectNonceFromCookieHeader(
			request.headers.get("cookie"),
			user.id,
		);
		if (!queryNonce || !cookieNonce || queryNonce !== cookieNonce) {
			return status(400, "Steam sign-in could not be verified");
		}
		const origin = webAppOriginForSteamConnect(request);
		const expectedReturnTo = buildSteamConnectCallbackUrl(origin, queryNonce);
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
				Location: `${origin}/me/settings/profile`,
				"Set-Cookie": clearSteamConnectCookie(),
			},
		});
	})
	.get("/steam/status", async ({ user, status }) => {
		if (!user) return status(401, "Sign in");
		const [conn] = await db
			.select({ steamId: patronSteamConnection.steamId })
			.from(patronSteamConnection)
			.where(eq(patronSteamConnection.userId, user.id))
			.limit(1);
		return { connected: Boolean(conn?.steamId) };
	})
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
			const storedPrice = (row.pricePayload ?? {}) as GamePricePayload;
			const cachedRegion = readCachedGamePriceRegion(storedPrice);
			const needsPriceRefresh = shouldRefreshGameSteamPrice({
				steamAppId: row.steamAppId,
				watchRegion,
				cachedRegion,
				priceSyncedAt: row.priceSyncedAt,
			});
			let refreshedPrice: GamePricePayload | null = null;
			if (needsPriceRefresh && row.steamAppId != null && watchRegion != null) {
				refreshedPrice = await refreshSteamPrice(
					row.igdbId,
					row.steamAppId,
					watchRegion,
					detailPayload,
				);
			}
			const pricePayload = resolveGamePricePayloadAfterRefresh(
				storedPrice,
				watchRegion,
				refreshedPrice,
				needsPriceRefresh,
			);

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
				viewerLog,
			};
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
