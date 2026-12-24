import { Elysia, t } from "elysia";

import { context } from "../context";
import { type QuotaWindow, spendQuota } from "../lib/patron-quota";
import {
	createRoadmapSuggestion,
	getMyRoadmapVotes,
	getPublicRoadmap,
	setRoadmapVote,
} from "../lib/roadmap";
import { parseSuggestion, RoadmapInputError } from "../lib/roadmap-input";

const DAY_MS = 86_400_000;

export const VOTE_WINDOWS: readonly QuotaWindow[] = [
	{ name: "minute", limit: 30, windowMs: 60_000 },
	{ name: "day", limit: 200, windowMs: DAY_MS },
];
export const SUGGESTION_WINDOWS: readonly QuotaWindow[] = [
	{ name: "day", limit: 3, windowMs: DAY_MS },
];

/** Public roadmap: anyone reads it, signed-in people vote and suggest. */
export const roadmapRoute = new Elysia({
	prefix: "/api/roadmap",
	tags: ["roadmap"],
})
	.use(context)
	.get("/", () => getPublicRoadmap())
	.get("/me", async ({ user, status }) => {
		if (!user) return status(401, "Sign in");
		return { votes: await getMyRoadmapVotes(user.id) };
	})
	.post(
		"/items/:id/vote",
		async ({ user, params, body, status }) => {
			if (!user) return status(401, "Sign in");
			if (!(await spendQuota(`roadmap-vote:${user.id}`, VOTE_WINDOWS))) {
				return status(
					429,
					"You've changed votes a lot just now. Try again later.",
				);
			}
			const result = await setRoadmapVote({
				userId: user.id,
				itemId: params.id,
				voted: body.voted,
			});
			if (!("error" in result)) return result;
			if (result.error === "closed") {
				return status(409, "Voting has closed on this feature.");
			}
			return status(404, "This feature is no longer on the roadmap.");
		},
		{
			params: t.Object({ id: t.String({ maxLength: 64 }) }),
			body: t.Object({ voted: t.Boolean() }),
		},
	)
	.post(
		"/suggestions",
		async ({ user, body, status }) => {
			if (!user) return status(401, "Sign in");
			let input: ReturnType<typeof parseSuggestion>;
			try {
				input = parseSuggestion(body);
			} catch (error) {
				if (error instanceof RoadmapInputError) {
					return status(400, error.message);
				}
				throw error;
			}
			if (
				!(await spendQuota(`roadmap-suggest:${user.id}`, SUGGESTION_WINDOWS))
			) {
				return status(
					429,
					"You can send three suggestions a day. Try again tomorrow.",
				);
			}
			await createRoadmapSuggestion({ userId: user.id, input });
			return { status: "pending" as const };
		},
		{
			// Rough caps only: `parseSuggestion` says exactly what is wrong.
			body: t.Object({
				title: t.String({ maxLength: 500 }),
				details: t.Optional(t.Union([t.String({ maxLength: 4000 }), t.Null()])),
			}),
		},
	);
