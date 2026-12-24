import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Elysia } from "elysia";

const runEpisodeNightStep = mock(async () => ({ cursor: null, sent: 2 }));
mock.module("../lib/episode-night-job", () => ({ runEpisodeNightStep }));
mock.module("@still/env/server", () => ({
	env: { REALTIME_INTERNAL_SECRET: "s3cret" },
}));

const { jobsRoute } = await import("./jobs");
const app = new Elysia().use(jobsRoute);

function call(body: unknown, auth?: string) {
	return app.handle(
		new Request("http://local/api/jobs/episode-night", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				...(auth ? { Authorization: auth } : {}),
			},
			body: JSON.stringify(body),
		}),
	);
}

describe("POST /api/jobs/episode-night", () => {
	beforeEach(() => runEpisodeNightStep.mockClear());

	test("refuses a missing secret", async () => {
		const res = await call({ runAt: Date.now(), cursor: 0 });
		expect(res.status).toBe(401);
		expect(runEpisodeNightStep).not.toHaveBeenCalled();
	});

	test("refuses a wrong secret", async () => {
		const res = await call({ runAt: Date.now(), cursor: 0 }, "Bearer nope");
		expect(res.status).toBe(401);
	});

	test("refuses a late run so nothing is sent the next morning", async () => {
		const res = await call(
			{ runAt: Date.now() - 2 * 60 * 60_000, cursor: 0 },
			"Bearer s3cret",
		);
		expect(res.status).toBe(409);
		expect(runEpisodeNightStep).not.toHaveBeenCalled();
	});

	test("runs one step and returns the cursor", async () => {
		const runAt = Date.now();
		const res = await call({ runAt, cursor: 0 }, "Bearer s3cret");
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ cursor: null, sent: 2 });
		expect(runEpisodeNightStep).toHaveBeenCalledWith(0, runAt);
	});
});
