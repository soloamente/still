import { Elysia, t } from "elysia";

import { context } from "../context";
import { hit } from "../lib/rate-limit";
import {
	normalizeTrafficPath,
	recordTrafficView,
	type TrafficDevice,
	trafficReferrerHost,
} from "../lib/site-traffic";
import { waitlistClientIp } from "../lib/waitlist-input";

const DEVICES: readonly TrafficDevice[] = ["mobile", "tablet", "desktop"];

/**
 * Cookieless page-view beacon (signed in or not). Stores aggregate counters
 * only — see `site-traffic.ts`. The IP is used for the in-memory rate limit
 * and never stored.
 */
export const analyticsRoute = new Elysia({
	prefix: "/api/analytics",
	tags: ["analytics"],
})
	.use(context)
	.post(
		"/view",
		async ({ body, user, request, status }) => {
			const ip = waitlistClientIp(request.headers);
			if (!hit(`analytics-view:${ip}`, { limit: 120, windowMs: 60_000 }).ok) {
				return status(429, "Slow down");
			}
			const siteHost = request.headers.get("host");
			await recordTrafficView({
				path: normalizeTrafficPath(body.path),
				referrerHost: trafficReferrerHost(body.referrer, siteHost),
				device: DEVICES.includes(body.device as TrafficDevice)
					? (body.device as TrafficDevice)
					: "desktop",
				isNewSession: body.isNewSession === true,
				isSignedIn: user != null,
			}).catch((error: unknown) => {
				console.error("[analytics] record view failed", error);
			});
			return { ok: true };
		},
		{
			body: t.Object({
				path: t.String({ maxLength: 512 }),
				referrer: t.Optional(t.String({ maxLength: 1024 })),
				device: t.Optional(t.String({ maxLength: 16 })),
				isNewSession: t.Optional(t.Boolean()),
			}),
		},
	);
