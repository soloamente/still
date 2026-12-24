import { db, profile } from "@still/db";
import { eq } from "drizzle-orm";
import { Elysia, t } from "elysia";

import { freshContext } from "../context";
import { loadOnboardingDeck } from "../lib/onboarding-deck";
import {
	ONBOARDING_TASTE_MAX_ITEMS,
	type OnboardingTasteItem,
} from "../lib/onboarding-taste";
import { hit } from "../lib/rate-limit";
import {
	assertEmailVerified,
	EmailVerificationRequiredError,
	emailVerificationRequiredBody,
	isPublicContentVisibility,
} from "../lib/require-verified-email";
import { routeBody } from "../lib/route-body";
import { saveOnboardingTaste } from "../lib/save-onboarding-taste";
import { ensureGameCached } from "./games";

/** First-run setup: titles to rate, and saving those ratings in one request. */
export const onboardingRoute = new Elysia({
	prefix: "/api/onboarding",
	tags: ["onboarding"],
})
	// Fresh: someone who just verified their email on a phone must not get a 403.
	.use(freshContext)
	.get("/deck", async ({ user, status }) => {
		if (!user) return status(401, "Sign in");
		return loadOnboardingDeck(ensureGameCached);
	})
	.post(
		"/taste",
		async ({ body: rawBody, user, status }) => {
			if (!user) return status(401, "Sign in");
			if (
				!hit(`onboarding:taste:${user.id}`, { limit: 6, windowMs: 60_000 }).ok
			) {
				return status(429, "Slow down");
			}
			const body = routeBody<{ items: OnboardingTasteItem[] }>(rawBody);
			const [own] = await db
				.select({ defaultVisibility: profile.defaultVisibility })
				.from(profile)
				.where(eq(profile.userId, user.id))
				.limit(1);
			if (!own) return status(400, "Save your profile first");

			const visibility = own.defaultVisibility ?? "public";
			if (isPublicContentVisibility(visibility)) {
				try {
					assertEmailVerified(user);
				} catch (e) {
					if (e instanceof EmailVerificationRequiredError) {
						return status(403, emailVerificationRequiredBody());
					}
					throw e;
				}
			}
			return saveOnboardingTaste({
				userId: user.id,
				items: body.items,
				visibility,
				ensureGame: ensureGameCached,
			});
		},
		{
			body: t.Object({
				items: t.Array(
					t.Object({
						kind: t.Union([
							t.Literal("movie"),
							t.Literal("tv"),
							t.Literal("game"),
						]),
						id: t.Integer({ minimum: 1 }),
						rating: t.Integer({ minimum: 1, maximum: 100 }),
						liked: t.Boolean(),
					}),
					{ minItems: 1, maxItems: ONBOARDING_TASTE_MAX_ITEMS },
				),
			}),
		},
	);
