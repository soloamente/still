import { afterEach, beforeEach, describe, expect, test } from "bun:test";

process.env.NEXT_PUBLIC_SERVER_URL ??= "http://localhost:3000";

const { fetchListsSearch } = await import("./still-api-fetch");

const realFetch = globalThis.fetch;
const realWindow = Object.getOwnPropertyDescriptor(globalThis, "window");

// Other suites leave a partial `window` behind; the URL then has no origin.
beforeEach(() => {
	Reflect.deleteProperty(globalThis, "window");
});

afterEach(() => {
	globalThis.fetch = realFetch;
	if (realWindow) Object.defineProperty(globalThis, "window", realWindow);
});

describe("fetchListsSearch", () => {
	test("reports a signed-out answer instead of throwing on its plain text", async () => {
		globalThis.fetch = (async () =>
			new Response("Sign in", { status: 401 })) as unknown as typeof fetch;

		const res = await fetchListsSearch("noir");

		expect(res.response.status).toBe(401);
		expect(res.data).toBeNull();
		expect(res.error).toEqual({ status: 401, raw: "Sign in" });
	});
});
