import { cors } from "@elysiajs/cors";
import { auth, maybeBlockAuthAdminHttp } from "@still/auth";
import { db } from "@still/db";
import { env } from "@still/env/server";
import { sql } from "drizzle-orm";
import { Elysia } from "elysia";
import { registerServerCacheHooks } from "../lib/register-server-cache-hooks";
import { adminAssetsRoute } from "../routes/admin-assets";
import { analyticsRoute } from "../routes/analytics";
import { authProvidersRoute } from "../routes/auth-providers";
import { achievementsRoute, badgesRoute } from "../routes/badges";
import { challengesRoute } from "../routes/challenges";
import { chatRoute } from "../routes/chat";
import { closeUpRoute } from "../routes/close-up";
import { commentsRoute } from "../routes/comments";
import { companionRoute } from "../routes/companion";
import { devotedRequestRoute } from "../routes/devoted-request";
import { feedRoute } from "../routes/feed";
import { feedbackRoute } from "../routes/feedback";
import { followsRoute } from "../routes/follows";
import { gameWishlistRoute } from "../routes/game-wishlist";
import { gamesRoute } from "../routes/games";
import { importRoute } from "../routes/import";
import { jobsRoute } from "../routes/jobs";
import { journalRoute } from "../routes/journal";
import { leaderboardRoute } from "../routes/leaderboard";
import { linkMatchRoute } from "../routes/link-match";
import { listsRoute } from "../routes/lists";
import { logsRoute } from "../routes/logs";
import { meDataRoute } from "../routes/me-data";
import { meDiscordRoute } from "../routes/me-discord";
import { meSecurityRoute } from "../routes/me-security";
import { meTimeZoneRoute } from "../routes/me-time-zone";
import { membersRoute } from "../routes/members";
import { monthRecapRoute } from "../routes/month-recap";
import { moviesRoute } from "../routes/movies";
import { musicRoutes } from "../routes/music-routes";
import { newsRoute } from "../routes/news";
import { notificationsRoute } from "../routes/notifications";
import { onboardingRoute } from "../routes/onboarding";
import { peopleRoute } from "../routes/people";
import { planFeaturesRoute } from "../routes/plan-features";
import { plansPublicRoute } from "../routes/plans-public";
import { polarWebhookRoute } from "../routes/polar-webhook";
import { postsRoute } from "../routes/posts";
import { productEventsRoute } from "../routes/product-events";
import { profilesRoute } from "../routes/profiles";
import { quotesRoute } from "../routes/quotes";
import { realtimeConnectRoute } from "../routes/realtime-connect";
import { realtimePresenceRoute } from "../routes/realtime-presence";
import { recommendationsRoute } from "../routes/recommendations";
import { referralsRoute } from "../routes/referrals";
import { reviewsRoute } from "../routes/reviews";
import { roadmapRoute } from "../routes/roadmap";
import { staffRoute } from "../routes/staff";
import { staffFeedbackRoute } from "../routes/staff-feedback";
import { staffRoadmapRoute } from "../routes/staff-roadmap";
import { streaksRoute } from "../routes/streaks";
import { tasteRoute } from "../routes/taste";
import { todayRoute } from "../routes/today";
import { tvRoute } from "../routes/tv";
import { tvWatchRoute } from "../routes/tv-watch";
import { waitlistRoute } from "../routes/waitlist";
import { watchlistRoute } from "../routes/watchlist";
import { handleAppError } from "./app-on-error";

registerServerCacheHooks();

/**
 * Pure Elysia app — no `listen`, no schedulers. Importable by clients
 * (via Eden Treaty) to grab the type without spinning up a process.
 *
 * Lives under `src/server/` so Vercel does not treat this file as the
 * serverless entry (which would transpile workspace imports to missing `.ts` paths).
 *
 * Compose order matters: CORS first, then the auth pass-through, then
 * the typed route tree, then the WebSocket endpoint.
 */
// `aot: false` disables Elysia's `new Function()` codegen optimizer, which
// Cloudflare Workers forbid ("Code generation from strings disallowed").
// The route chain is longer than TypeScript's instantiation limit (TS2589). The
// error is only about depth, and web builds type-check this file, so it is silenced.
// @ts-expect-error TS2589
export const app = new Elysia({ aot: false })
	.use(
		cors({
			// Dev: allow localhost + 127.0.0.1 even when CORS_ORIGIN is a LAN IP
			// (phone/Expo testing). Production stays pinned to CORS_ORIGIN only.
			origin:
				env.NODE_ENV === "development"
					? [env.CORS_ORIGIN, "http://localhost:3001", "http://127.0.0.1:3001"]
					: env.CORS_ORIGIN,
			methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
			allowedHeaders: ["Content-Type", "Authorization"],
			credentials: true,
		}),
	)
	// Better Auth handler — uses its own internal router. On Workers this route is
	// bypassed: `worker.ts` routes `/api/auth/*` to `auth.handler` before Elysia,
	// so the body stream isn't consumed. This handles the Bun local-dev entry.
	.all("/api/auth/*", async (ctx) => {
		const { request } = ctx;
		if (request.method !== "POST" && request.method !== "GET") {
			return ctx.status(405);
		}
		// Native BA admin ban/set-role/unban skip Sense `outranks` — refuse HTTP.
		const blocked = maybeBlockAuthAdminHttp(request);
		if (blocked) return blocked;
		// `aot: false` (required for Workers) puts Elysia in dynamic mode, which
		// eagerly drains the request body into `ctx.body` before this handler
		// runs. Request bodies are single-use, so passing the original `request`
		// to Better Auth throws "Body already used". Rebuild the Request from the
		// parsed body so Better Auth can read it itself.
		const init: RequestInit = {
			method: request.method,
			headers: request.headers,
		};
		if (request.method === "POST" && ctx.body != null) {
			init.body =
				typeof ctx.body === "string" ? ctx.body : JSON.stringify(ctx.body);
		}
		return auth.handler(new Request(request.url, init));
	})
	// Liveness probe.
	.get("/", () => ({ ok: true, name: "still-server", version: "0.1.0" }))
	.get("/api/health/db", async ({ set }) => {
		try {
			await db.execute(sql`select 1 as ok`);
			return { ok: true };
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err);
			const cause =
				err instanceof Error && err.cause instanceof Error
					? err.cause.message
					: "";
			const quotaExceeded =
				message.includes("402") ||
				cause.includes("data transfer quota") ||
				cause.includes("exceeded the data transfer");
			set.status = 503;
			return {
				ok: false,
				code: quotaExceeded ? "NEON_QUOTA_EXCEEDED" : "DATABASE_UNAVAILABLE",
				message: quotaExceeded
					? "Neon data transfer quota exceeded — upgrade the plan or wait for reset."
					: "Database is not reachable.",
			};
		}
	})
	.use(moviesRoute)
	.use(gamesRoute)
	.use(gameWishlistRoute)
	.use(musicRoutes)
	.use(tvRoute)
	.use(tvWatchRoute)
	.use(peopleRoute)
	.use(logsRoute)
	.use(reviewsRoute)
	.use(linkMatchRoute)
	.use(quotesRoute)
	.use(watchlistRoute)
	.use(listsRoute)
	.use(profilesRoute)
	.use(productEventsRoute)
	.use(tasteRoute)
	.use(todayRoute)
	.use(recommendationsRoute)
	.use(challengesRoute)
	.use(streaksRoute)
	.use(importRoute)
	.use(meDataRoute)
	.use(meDiscordRoute)
	.use(meSecurityRoute)
	.use(meTimeZoneRoute)
	.use(companionRoute)
	.use(followsRoute)
	.use(feedRoute)
	.use(feedbackRoute)
	.use(leaderboardRoute)
	.use(membersRoute)
	.use(monthRecapRoute)
	.use(postsRoute)
	.use(commentsRoute)
	.use(badgesRoute)
	.use(achievementsRoute)
	.use(newsRoute)
	.use(journalRoute)
	.use(chatRoute)
	.use(notificationsRoute)
	.use(onboardingRoute)
	.use(realtimePresenceRoute)
	.use(realtimeConnectRoute)
	.use(analyticsRoute)
	.use(staffRoute)
	.use(staffFeedbackRoute)
	.use(roadmapRoute)
	.use(staffRoadmapRoute)
	.use(adminAssetsRoute)
	.use(jobsRoute)
	.use(closeUpRoute)
	.use(planFeaturesRoute)
	.use(plansPublicRoute)
	.use(authProvidersRoute)
	.use(devotedRequestRoute)
	.use(referralsRoute)
	.use(waitlistRoute)
	.use(polarWebhookRoute)
	.onError(handleAppError);

export type App = typeof app;

// Vercel Elysia expects a default export when this module is the function entry.
export default app;
