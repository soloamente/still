import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { Elysia, t } from "elysia";

import {
	handleAppError,
	mapElysiaErrorStatus,
	UNEXPECTED_ERROR_MESSAGE,
} from "./app-on-error";

describe("mapElysiaErrorStatus", () => {
	test("NOT_FOUND maps to 404", () => {
		expect(mapElysiaErrorStatus("NOT_FOUND")).toBe(404);
	});

	test("VALIDATION maps to 422", () => {
		expect(mapElysiaErrorStatus("VALIDATION")).toBe(422);
	});

	test("unknown codes map to 500", () => {
		expect(mapElysiaErrorStatus("UNKNOWN")).toBe(500);
	});
});

describe("handleAppError", () => {
	const databaseError = new DrizzleQueryError(
		'select "id", "title" from "roadmap_item" where "id" = $1',
		["secret-param"],
		new Error('relation "roadmap_item" does not exist'),
	);

	// Same `aot: false` mode as the real app, so errors take the same path.
	const app = new Elysia({ aot: false })
		.get("/database", () => {
			throw databaseError;
		})
		.get("/coded", () => {
			throw Object.assign(new Error("internal detail"), { code: "42P01" });
		})
		.post("/upstream", () => JSON.parse("<html>upstream detail"))
		.post("/validated", ({ body }) => body, {
			body: t.Object({ rating: t.Number() }),
		})
		.onError(handleAppError);

	const postJson = (body: string, path = "/validated") =>
		app.handle(
			new Request(`http://localhost${path}`, {
				method: "POST",
				headers: { "content-type": "application/json" },
				body,
			}),
		);

	let consoleError: ReturnType<typeof spyOn<Console, "error">>;
	beforeEach(() => {
		consoleError = spyOn(console, "error").mockImplementation(() => {});
	});
	afterEach(() => {
		consoleError.mockRestore();
	});

	test("hides the SQL of a failed database query", async () => {
		const response = await app.handle(new Request("http://localhost/database"));
		const text = await response.text();

		expect(response.status).toBe(500);
		expect(JSON.parse(text).error).toBe(UNEXPECTED_ERROR_MESSAGE);
		expect(text).not.toMatch(/select|roadmap_item|secret-param/i);
	});

	test("logs the full database error", async () => {
		await app.handle(new Request("http://localhost/database"));

		expect(consoleError.mock.calls[0]?.[1]).toBe(databaseError);
	});

	test("keeps the code of an unexpected error", async () => {
		const response = await app.handle(new Request("http://localhost/coded"));

		expect(await response.json()).toEqual({
			error: UNEXPECTED_ERROR_MESSAGE,
			code: "42P01",
		});
	});

	test("still explains a validation error", async () => {
		const response = await postJson('{"rating":"ten"}');
		const body = (await response.json()) as { error: string; code: string };

		expect(response.status).toBe(422);
		expect(body.code).toBe("VALIDATION");
		expect(body.error).toContain("rating");
	});

	test("keeps the parse error message", async () => {
		const response = await postJson("{not json");
		const body = (await response.json()) as { error: string; code: string };

		expect(response.status).toBe(400);
		expect(body.code).toBe("PARSE");
		expect(body.error).not.toBe(UNEXPECTED_ERROR_MESSAGE);
	});

	test("hides a JSON failure from our own code", async () => {
		const response = await postJson("{}", "/upstream");
		const body = (await response.json()) as { error: string };

		expect(response.status).toBe(500);
		expect(body.error).toBe(UNEXPECTED_ERROR_MESSAGE);
	});

	test("keeps the not-found message", async () => {
		const response = await app.handle(new Request("http://localhost/missing"));

		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({
			error: "NOT_FOUND",
			code: "NOT_FOUND",
		});
	});
});
