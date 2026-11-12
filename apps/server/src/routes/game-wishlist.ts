import { db, game, gameWishlist } from "@still/db";
import { and, desc, eq } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { context } from "../context";
import { insertPatronGameWishlistState } from "../lib/game-patron-library-db";
import { hit } from "../lib/rate-limit";
import { routeBody } from "../lib/route-body";

export {
	applyPatronGameLog,
	applyPatronGameWishlist,
	createMemoryGamePatronLibraryStore,
	resolveSteamPublishOnGameLog,
} from "../lib/game-patron-library";

export { upsertPatronGameLogDb } from "../lib/game-patron-library-db";

export const gameWishlistRoute = new Elysia({
	prefix: "/api/game-wishlist",
	tags: ["game-wishlist"],
})
	.use(context)
	.get("/me", async ({ user, status }) => {
		if (!user) return status(401, "Sign in");
		const rows = await db
			.select({
				igdbId: game.igdbId,
				title: game.title,
				year: game.year,
				coverUrl: game.coverUrl,
				addedAt: gameWishlist.addedAt,
			})
			.from(gameWishlist)
			.innerJoin(game, eq(gameWishlist.gameId, game.igdbId))
			.where(eq(gameWishlist.userId, user.id))
			.orderBy(desc(gameWishlist.addedAt));
		return { games: rows };
	})
	.post(
		"/",
		async ({ body: rawBody, user, status }) => {
			if (!user) return status(401, "Sign in to save a game");
			if (
				!hit(`game-wishlist:create:${user.id}`, {
					limit: 30,
					windowMs: 60_000,
				}).ok
			) {
				return status(429, "Slow down");
			}
			const body = routeBody<{ gameId: number }>(rawBody);
			const [gameRow] = await db
				.select({ igdbId: game.igdbId })
				.from(game)
				.where(eq(game.igdbId, body.gameId))
				.limit(1);
			if (!gameRow) return status(404, "Game not found");

			const result = await insertPatronGameWishlistState({
				userId: user.id,
				gameId: body.gameId,
			});
			return { ok: true, inserted: result.inserted };
		},
		{ body: t.Object({ gameId: t.Integer() }) },
	)
	.delete(
		"/:gameId",
		async ({ params, user, status }) => {
			if (!user) return status(401, "Sign in");
			const gameId = Number(params.gameId);
			if (!Number.isFinite(gameId)) return status(400, "Invalid game id");
			await db
				.delete(gameWishlist)
				.where(
					and(
						eq(gameWishlist.userId, user.id),
						eq(gameWishlist.gameId, gameId),
					),
				);
			return { ok: true };
		},
		{ params: t.Object({ gameId: t.String() }) },
	);
