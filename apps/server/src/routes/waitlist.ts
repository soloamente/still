import { Elysia, t } from "elysia";

import { hit } from "../lib/rate-limit";
import { joinWaitlist, sendWaitlistConfirmation } from "../lib/waitlist";
import {
	normalizeWaitlistEmail,
	normalizeWaitlistInterests,
	readReferralCodeFromCookieHeader,
	WAITLIST_SOURCES,
	waitlistClientIp,
} from "../lib/waitlist-input";

/** 10 joins per IP per 15 minutes — plenty for a household, useless for a script. */
const WAITLIST_RATE_LIMIT = 10;
const WAITLIST_RATE_WINDOW_MS = 15 * 60_000;

const waitlistBody = t.Object({
	// Format is checked by `normalizeWaitlistEmail` so bad input is a clean 400.
	email: t.String({ maxLength: 320 }),
	source: t.Union(WAITLIST_SOURCES.map((s) => t.Literal(s))),
	interests: t.Optional(t.Array(t.String({ maxLength: 32 }), { maxItems: 10 })),
});

/**
 * Public, unauthenticated early-access signup. New and repeat emails get the
 * same `{ ok: true }` so the endpoint doesn't reveal who is already listed.
 * (The confirmation send makes first joins slightly slower — acceptable for a
 * waitlist; move it to a background queue if that ever matters.)
 */
export const waitlistRoute = new Elysia({
	prefix: "/api/waitlist",
	tags: ["waitlist"],
}).post(
	"/",
	async ({ body, request, status }) => {
		const ip = waitlistClientIp(request.headers);
		if (
			!hit(`waitlist:ip:${ip}`, {
				limit: WAITLIST_RATE_LIMIT,
				windowMs: WAITLIST_RATE_WINDOW_MS,
			}).ok
		) {
			return status(429, "Too many tries — wait a few minutes");
		}

		const email = normalizeWaitlistEmail(body.email);
		if (!email) return status(400, "Enter a full email address");

		const { created } = await joinWaitlist({
			email,
			source: body.source,
			interests: normalizeWaitlistInterests(body.interests),
			referralCode: readReferralCodeFromCookieHeader(
				request.headers.get("cookie"),
			),
		});

		if (created) {
			// Belt and braces: the helper already swallows provider errors.
			await sendWaitlistConfirmation(email).catch((err) => {
				console.error("[waitlist] confirmation email failed", err);
			});
		}

		return { ok: true as const };
	},
	{ body: waitlistBody },
);
