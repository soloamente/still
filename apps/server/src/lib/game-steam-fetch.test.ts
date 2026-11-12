import { afterEach, describe, expect, test } from "bun:test";

import { fetchSteamAppDetails } from "./game-steam-fetch";

const originalFetch = globalThis.fetch;

afterEach(() => {
	globalThis.fetch = originalFetch;
});

describe("fetchSteamAppDetails", () => {
	test("network throw still omits Steam data (returns null)", async () => {
		globalThis.fetch = () => {
			throw new Error("ECONNRESET");
		};
		expect(await fetchSteamAppDetails(570, "us")).toBeNull();
	});
});
