import { describe, expect, test } from "bun:test";

import {
	buildSteamConnectCallbackUrl,
	buildSteamOpenIdRedirectUrl,
	readSteamConnectNonceFromCookieHeader,
	STEAM_OPENID_ENDPOINT,
	steamIdFromOpenIdClaimedId,
	validateSteamOpenIdCallbackParams,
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
		const returnTo = buildSteamConnectCallbackUrl(
			"https://sense.app",
			"nonce-abc",
		);
		const url = new URL(
			buildSteamOpenIdRedirectUrl({
				returnTo,
				realm: "https://sense.app",
			}),
		);
		expect(url.hostname).toBe("steamcommunity.com");
		expect(url.searchParams.get("openid.mode")).toBe("checkid_setup");
		expect(url.searchParams.get("openid.return_to")).toBe(returnTo);
		expect(url.searchParams.get("openid.realm")).toBe("https://sense.app");
	});
});

describe("Steam connect callback guards", () => {
	test("reads the nonce cookie only for the signed-in patron", () => {
		expect(
			readSteamConnectNonceFromCookieHeader(
				"still:steam-connect:v1=user_1.nonce-abc",
				"user_1",
			),
		).toBe("nonce-abc");
		expect(
			readSteamConnectNonceFromCookieHeader(
				"still:steam-connect:v1=user_2.nonce-abc",
				"user_1",
			),
		).toBeNull();
	});

	test("requires Steam endpoint and return_to", () => {
		const returnTo = buildSteamConnectCallbackUrl(
			"https://sense.app",
			"nonce-abc",
		);
		expect(
			validateSteamOpenIdCallbackParams({
				params: {
					"openid.mode": "id_res",
					"openid.op_endpoint": STEAM_OPENID_ENDPOINT,
					"openid.return_to": returnTo,
				},
				expectedReturnTo: returnTo,
				expectedNonce: "nonce-abc",
			}),
		).toBe(true);
		expect(
			validateSteamOpenIdCallbackParams({
				params: {
					"openid.mode": "id_res",
					"openid.op_endpoint": "https://evil.example/openid/login",
					"openid.return_to": returnTo,
				},
				expectedReturnTo: returnTo,
				expectedNonce: "nonce-abc",
			}),
		).toBe(false);
	});
});
