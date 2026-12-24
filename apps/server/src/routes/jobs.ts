import { env } from "@still/env/server";
import { constantTimeEqual } from "@still/realtime";
import { Elysia, t } from "elysia";

import { runEpisodeNightStep } from "../lib/episode-night-job";
import { runArtistReleasesStep } from "../lib/music/music-artist-releases";

/** A run whose scheduled time is further than this from now is skipped, never sent late. */
const MAX_RUN_DRIFT_MS = 60 * 60_000;

function authorised(header: string | null | undefined): boolean {
	const secret = env.REALTIME_INTERNAL_SECRET;
	if (!secret || !header?.startsWith("Bearer ")) return false;
	return constantTimeEqual(header.slice(7), secret);
}

/** Scheduled jobs, called by the realtime Worker's Cron Trigger with the internal secret. */
export const jobsRoute = new Elysia({
	prefix: "/api/jobs",
	tags: ["jobs"],
})
	.post(
		"/episode-night",
		async ({ body, request, status }) => {
			if (!authorised(request.headers.get("Authorization"))) {
				return status(401, "Unauthorized");
			}
			if (Math.abs(Date.now() - body.runAt) > MAX_RUN_DRIFT_MS) {
				return status(409, "Run is too late");
			}
			return runEpisodeNightStep(body.cursor, body.runAt);
		},
		{
			body: t.Object({
				runAt: t.Number(),
				cursor: t.Integer({ minimum: 0 }),
			}),
		},
	)
	.post(
		"/artist-releases",
		async ({ body, request, status }) => {
			if (!authorised(request.headers.get("Authorization"))) {
				return status(401, "Unauthorized");
			}
			if (Math.abs(Date.now() - body.runAt) > MAX_RUN_DRIFT_MS) {
				return status(409, "Run is too late");
			}
			return runArtistReleasesStep(body.cursor, body.runAt);
		},
		{
			body: t.Object({
				runAt: t.Number(),
				cursor: t.String({ maxLength: 64 }),
			}),
		},
	);
