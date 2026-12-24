import "dotenv/config";
import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

/** Polar is opt-in — blank or invalid dashboard placeholders must not crash boot. */
function optionalNonEmptyString() {
	return z.preprocess((val) => {
		if (typeof val !== "string") return undefined;
		const trimmed = val.trim();
		return trimmed.length > 0 ? trimmed : undefined;
	}, z.string().min(1).optional());
}

function optionalUrl() {
	return z.preprocess((val) => {
		if (typeof val !== "string") return undefined;
		const trimmed = val.trim();
		if (!trimmed) return undefined;
		return z.url().safeParse(trimmed).success ? trimmed : undefined;
	}, z.url().optional());
}

/** Server-only env schema — extracted so `createEnv<undefined, …>` keeps `clientPrefix` unset under TS 6 / Vercel checks. */
const serverEnv = {
	DATABASE_URL: z.string().min(1),
	BETTER_AUTH_SECRET: z.string().min(32),
	BETTER_AUTH_URL: z.url(),
	POLAR_ACCESS_TOKEN: optionalNonEmptyString(),
	POLAR_SUCCESS_URL: optionalUrl(),
	POLAR_WEBHOOK_SECRET: optionalNonEmptyString(),
	POLAR_SERVER: z.enum(["sandbox", "production"]).default("sandbox"),
	POLAR_PRODUCT_ATTUNED_MONTHLY: optionalNonEmptyString(),
	POLAR_PRODUCT_ATTUNED_YEARLY: optionalNonEmptyString(),
	POLAR_PRODUCT_IMMERSED_MONTHLY: optionalNonEmptyString(),
	POLAR_PRODUCT_IMMERSED_YEARLY: optionalNonEmptyString(),
	POLAR_PRODUCT_DEVOTED_MONTHLY: optionalNonEmptyString(),
	POLAR_PRODUCT_DEVOTED_YEARLY: optionalNonEmptyString(),
	POLAR_DISCOUNT_REFERRAL10: optionalNonEmptyString(),
	CORS_ORIGIN: z.url(),
	NODE_ENV: z
		.enum(["development", "production", "test"])
		.default("development"),
	// TMDb v3 API key (or read-only v4 JWT; both work via lib/tmdb.ts).
	// Without this, movie search and rails are empty — create a key at
	// https://www.themoviedb.org/settings/api
	TMDB_API_KEY: z.string().min(10).optional(),
	/**
	 * External quote catalog provider slug.
	 * - `moviefamous` — free keyless bulk catalog (recommended for dev)
	 * - `moviequotes` — MovieQuotes.rocks (paid; free tier is only 20 quotes)
	 */
	QUOTE_API_PROVIDER: z.enum(["moviefamous", "moviequotes", "stub"]).optional(),
	/** API key from https://moviequotes.rocks (Google form in their docs). */
	MOVIQUOTES_API_KEY: optionalNonEmptyString(),
	/** When `true`, seed empty film Quotes tabs from the configured provider. */
	QUOTE_IMPORT_ENABLED: z
		.enum(["true", "false", "1", "0", "yes", "no"])
		.optional(),
	/**
	 * ISO 3166-1 alpha-2 (e.g. `US`, `IT`) — used for (1) TMDb discover
	 * `watch_region` with monetization filters and (2) default `region` for
	 * “newest in cinemas” theatrical discover (`primary_release_date.lte`).
	 * Defaults to `US` in code when unset.
	 */
	TMDB_WATCH_REGION: z.string().length(2).optional(),
	// Vercel Blob token for avatar/banner uploads. Optional in dev — uploads
	// simply degrade to local stub URLs when unset.
	BLOB_READ_WRITE_TOKEN: z.string().min(1).optional(),
	// Must match the store setting in the Vercel dashboard. New Blob stores are
	// often "private"; using `public` uploads against a private store fails at
	// `put()` time. Set to `private` for private stores (banners are served
	// through GET /api/profiles/banner/:handle which streams via `get()`).
	BLOB_STORE_ACCESS: z.enum(["public", "private"]).default("public"),
	// Resend API key for transactional email (account-deletion verification).
	// Optional — when unset (local dev), emails fall back to console logging.
	RESEND_API_KEY: optionalNonEmptyString(),
	// Verified Resend sender, e.g. "Sense <noreply@updates.example.com>".
	EMAIL_FROM: optionalNonEmptyString(),
	/**
	 * Review translation runs on one of two engines, whichever key is present.
	 * Both optional: with neither, the translate control is hidden and
	 * `POST /api/reviews/:id/translate` reports the feature as unconfigured
	 * rather than failing at request time.
	 *
	 * Google AI Studio key (`AIza…` or the newer `AQ.…` auth key). Takes
	 * precedence — it talks to `generativelanguage.googleapis.com` directly.
	 */
	GOOGLE_GENERATIVE_AI_API_KEY: optionalNonEmptyString(),
	/** Vercel AI Gateway key (`vck_…`). Used when no Google key is set. */
	AI_GATEWAY_API_KEY: optionalNonEmptyString(),
	/**
	 * Model id for review translation. Defaults per engine in
	 * `review-translation-provider.ts` — the gateway needs a `google/` prefix
	 * that the direct Google provider must not receive.
	 */
	REVIEW_TRANSLATION_MODEL: optionalNonEmptyString(),
	/**
	 * Streaming Availability API (movieofthenight) — rent/buy prices for the
	 * Streaming tab. Optional: when unset, checkmarks stay presence-only.
	 * Key from developers.movieofthenight.com or RapidAPI.
	 */
	STREAMING_AVAILABILITY_API_KEY: optionalNonEmptyString(),
	/**
	 * Override API host. Defaults to direct v4
	 * (`https://api.movieofthenight.com/v4`). Set to the RapidAPI host when the
	 * key came from rapidapi.com.
	 */
	STREAMING_AVAILABILITY_BASE_URL: optionalUrl(),
	/**
	 * IsThereAnyDeal app (https://isthereanydeal.com/apps/my/).
	 * Price reads send `ITAD_API_KEY` only. The client id and secret are the
	 * OAuth pair from the same registration and are not sent on those calls.
	 * Their limit is 1000 requests per 5 minutes, so results are cached.
	 */
	ITAD_API_KEY: optionalNonEmptyString(),
	ITAD_CLIENT_ID: optionalNonEmptyString(),
	ITAD_CLIENT_SECRET: optionalNonEmptyString(),
	/**
	 * GG.deals prices API (https://gg.deals/api/prices/).
	 * One Steam app id is one record. The free key allows 100 records a minute
	 * and 1000 an hour, so a title is cached. The game page URL is shown as sent.
	 */
	GG_DEALS_API_KEY: optionalNonEmptyString(),
	// Upstash Redis REST — optional in dev; realtime publish/SSE no-op when unset.
	UPSTASH_REDIS_REST_URL: optionalUrl(),
	UPSTASH_REDIS_REST_TOKEN: optionalNonEmptyString(),
	// Cloudflare Realtime Worker — optional; when unset, Upstash SSE is used.
	REALTIME_WORKER_URL: optionalUrl(),
	REALTIME_JWT_SECRET: optionalNonEmptyString(),
	REALTIME_INTERNAL_SECRET: optionalNonEmptyString(),
	// Public base URL of the R2 media bucket (review audio), e.g.
	// https://media.sense.fans. When unset, audio falls back to Vercel Blob.
	MEDIA_PUBLIC_BASE: optionalUrl(),
	/** Cloudflare account id — optional; speeds up local R2 image reads via S3 API. */
	R2_ACCOUNT_ID: optionalNonEmptyString(),
	/** R2 S3 API credentials — optional; preferred local dev path for profile media. */
	R2_ACCESS_KEY_ID: optionalNonEmptyString(),
	R2_SECRET_ACCESS_KEY: optionalNonEmptyString(),
	/** Private images bucket (default `cue-assets`). */
	R2_ASSETS_BUCKET: optionalNonEmptyString(),
	/**
	 * Discord profile activity (Worker-backed) — opt-in; requires flag plus Discord +
	 * presence Worker env vars (see `isDiscordActivityEnabled` in server lib).
	 */
	DISCORD_ACTIVITY_ENABLED: z
		.enum(["true", "false", "1", "0", "yes", "no"])
		.optional(),
	/** Discord OAuth application id. */
	DISCORD_CLIENT_ID: optionalNonEmptyString(),
	DISCORD_CLIENT_SECRET: optionalNonEmptyString(),
	/** Bot token — guild join/kick only. Gateway token lives on the presence Worker. */
	DISCORD_BOT_TOKEN: optionalNonEmptyString(),
	/** Sense Presence guild snowflake — minimal guild for reading patron presence. */
	DISCORD_PRESENCE_GUILD_ID: optionalNonEmptyString(),
	/** Public funding bar target — counting Polar-paid Pro toward Discord VPS. */
	DISCORD_ACTIVITY_PRO_TARGET: optionalNonEmptyString(),
	/** Discord presence Worker base, e.g. `http://127.0.0.1:8788` (not public). */
	DISCORD_PRESENCE_WORKER_URL: optionalUrl(),
	/** Bearer secret shared with the Discord presence Worker internal routes. */
	DISCORD_PRESENCE_INTERNAL_SECRET: optionalNonEmptyString(),
	/**
	 * Sign in with Apple — optional, mirrors the Discord block. Without these the
	 * provider is not registered and iOS falls back to email sign-in.
	 * `APPLE_CLIENT_ID` is the Services ID (web flow); `APPLE_APP_BUNDLE_IDENTIFIER`
	 * is the iOS bundle ID and is required for native idToken sign-in.
	 */
	APPLE_CLIENT_ID: optionalNonEmptyString(),
	APPLE_TEAM_ID: optionalNonEmptyString(),
	APPLE_KEY_ID: optionalNonEmptyString(),
	/** Contents of the .p8 private key, newlines may be escaped as \n. */
	APPLE_PRIVATE_KEY: optionalNonEmptyString(),
	APPLE_APP_BUNDLE_IDENTIFIER: optionalNonEmptyString(),
	/**
	 * Social sign-in — each provider shows on /sign-in and /sign-up only when both
	 * its id and secret are set (see `packages/auth/src/lib/social-providers.ts`).
	 * Redirect URI: `{BETTER_AUTH_URL}/api/auth/callback/{provider}`.
	 */
	GOOGLE_CLIENT_ID: optionalNonEmptyString(),
	GOOGLE_CLIENT_SECRET: optionalNonEmptyString(),
	GITHUB_CLIENT_ID: optionalNonEmptyString(),
	GITHUB_CLIENT_SECRET: optionalNonEmptyString(),
	/** X (Twitter) OAuth 2.0 client. */
	TWITTER_CLIENT_ID: optionalNonEmptyString(),
	TWITTER_CLIENT_SECRET: optionalNonEmptyString(),
	/** Twitch login — separate from IGDB's `TWITCH_CLIENT_*` (may hold the same app's values). */
	TWITCH_AUTH_CLIENT_ID: optionalNonEmptyString(),
	TWITCH_AUTH_CLIENT_SECRET: optionalNonEmptyString(),
	/**
	 * Music. The catalogue needs no key. MusicBrainz asks clients to name
	 * themselves and give a contact, e.g. `Sense/1.0 (https://example.com)`.
	 */
	MUSICBRAINZ_USER_AGENT: optionalNonEmptyString(),
	/** For an artist's top songs, which ListenBrainz only gives with a token. */
	LISTENBRAINZ_TOKEN: optionalNonEmptyString(),
	/** Spotify app. A new app accepts 5 users until Spotify approves more. */
	SPOTIFY_CLIENT_ID: optionalNonEmptyString(),
	SPOTIFY_CLIENT_SECRET: optionalNonEmptyString(),
	/** MusicKit key (.p8) from a paid Apple Developer account. */
	APPLE_MUSIC_TEAM_ID: optionalNonEmptyString(),
	APPLE_MUSIC_KEY_ID: optionalNonEmptyString(),
	APPLE_MUSIC_PRIVATE_KEY: optionalNonEmptyString(),
	/** Last.fm API account. Commercial use needs Last.fm's written consent. */
	LASTFM_API_KEY: optionalNonEmptyString(),
	LASTFM_API_SECRET: optionalNonEmptyString(),
};

export const env = createEnv<undefined, typeof serverEnv>({
	server: serverEnv,
	runtimeEnv: process.env,
	emptyStringAsUndefined: true,
});
