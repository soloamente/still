/**
 * Preloaded before every server test (see `bunfig.toml`).
 *
 * Bun loads `apps/server/.env` on its own, so without this a test that forgets
 * to mock `db` or Redis reads and writes live data. With this address the Neon
 * driver builds an invalid URL and the Postgres driver is refused on port 1, so
 * such a query fails at once. Redis falls back to its in-process stand-in.
 *
 * Blank rather than deleted: `dotenv` fills in keys that are missing.
 */
process.env.DATABASE_URL = "postgres://test:test@127.0.0.1:1/test";
process.env.UPSTASH_REDIS_REST_URL = "";
process.env.UPSTASH_REDIS_REST_TOKEN = "";
