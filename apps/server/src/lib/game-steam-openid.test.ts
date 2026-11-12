import { describe, expect, test } from "bun:test";

import {
	buildSteamOpenIdRedirectUrl,
	steamIdFromOpenIdClaimedId,
} from "./game-steam-openid";

describe("steamIdFromOpenIdClaimedId", () => {
	test("parses the patron id from claimed_id", () => {
		expect(
			steamIdFromOpenIdClaimedId(
				"https://steamcommunity.com/openid/id/76561197960287930",
			),
		).toBe("76561197960287930");
	});

	test("rejects malformed claimed ids", () => {
		expect(
			steamIdFromOpenIdClaimedId("https://example.com/not-steam"),
		).toBeNull();
	});
});

describe("buildSteamOpenIdRedirectUrl", () => {
	test("targets Steam login with return_to and realm", () => {
		const url = new URL(
			buildSteamOpenIdRedirectUrl({
				returnTo: "https://sense.app/api/games/steam/connect/callback",
				realm: "https://sense.app",
			}),
		);
		expect(url.hostname).toBe("steamcommunity.com");
		expect(url.searchParams.get("openid.mode")).toBe("checkid_setup");
		expect(url.searchParams.get("openid.return_to")).toBe(
			"https://sense.app/api/games/steam/connect/callback",
		);
		expect(url.searchParams.get("openid.realm")).toBe("https://sense.app");
	});
});
