import { env } from "@still/env/server";
import { Elysia, t } from "elysia";

import { context } from "../context";
import { getShowAdultContentForUser } from "../lib/adult-content-user-pref";
import { findLinkMatch, type LinkMatchTarget } from "../lib/link-match";
import { hit } from "../lib/rate-limit";
import { getTmdbLanguageForUser } from "../lib/tmdb-poster-language";

const LINK_MATCH_RATE_LIMIT = 60;
const LINK_MATCH_RATE_WINDOW_MS = 60_000;

/**
 * Names the film, show or person behind a link pasted into a review. Takes ids
 * only, never an address, so there is nothing here for the server to open.
 */
export const linkMatchRoute = new Elysia({ tags: ["reviews"] })
	.use(context)
	.get(
		"/api/link-match",
		async ({ query, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (
				!hit(`link-match:${user.id}`, {
					limit: LINK_MATCH_RATE_LIMIT,
					windowMs: LINK_MATCH_RATE_WINDOW_MS,
				}).ok
			) {
				return status(429, "Too many links at once. Try again in a minute.");
			}

			const { imdbId, kind, tmdbId } = query;
			const target: LinkMatchTarget | null = imdbId
				? { imdbId }
				: kind && tmdbId
					? { kind, tmdbId }
					: null;
			if (!target) return status(400, "Send an IMDb id, or a kind and TMDB id");
			if (!env.TMDB_API_KEY) return { match: null };

			const [language, showAdultContent] = await Promise.all([
				getTmdbLanguageForUser(user.id),
				getShowAdultContentForUser(user.id),
			]);
			try {
				return {
					match: await findLinkMatch(target, { language, showAdultContent }),
				};
			} catch (error) {
				// A dead id or a TMDB outage only means there is nothing to suggest.
				console.warn("[link-match] lookup failed", error);
				return { match: null };
			}
		},
		{
			query: t.Object({
				imdbId: t.Optional(t.String({ pattern: "^(tt|nm)[0-9]{7,10}$" })),
				kind: t.Optional(
					t.Union([t.Literal("movie"), t.Literal("tv"), t.Literal("person")]),
				),
				tmdbId: t.Optional(
					t.Numeric({ minimum: 1, maximum: 2_147_483_647, multipleOf: 1 }),
				),
			}),
		},
	);
