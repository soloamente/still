import { describe, expect, test } from "bun:test";
import {
	buildOAuthSocialProviders,
	discordScopeGrantsGuildJoin,
	enabledSocialProviderIds,
	type SocialProviderEnv,
	signInProviderIds,
} from "./social-providers";

const allKeys: SocialProviderEnv = {
	GOOGLE_CLIENT_ID: "g",
	GOOGLE_CLIENT_SECRET: "gs",
	GITHUB_CLIENT_ID: "gh",
	GITHUB_CLIENT_SECRET: "ghs",
	TWITTER_CLIENT_ID: "x",
	TWITTER_CLIENT_SECRET: "xs",
	TWITCH_AUTH_CLIENT_ID: "t",
	TWITCH_AUTH_CLIENT_SECRET: "ts",
	DISCORD_CLIENT_ID: "d",
	DISCORD_CLIENT_SECRET: "ds",
};

describe("enabledSocialProviderIds", () => {
	test("returns nothing without keys", () => {
		expect(enabledSocialProviderIds({}, { hasApple: false })).toEqual([]);
	});

	test("lists configured providers in display order", () => {
		expect(enabledSocialProviderIds(allKeys, { hasApple: true })).toEqual([
			"google",
			"apple",
			"discord",
			"github",
			"twitch",
			"twitter",
		]);
	});

	test("needs both id and secret", () => {
		expect(
			enabledSocialProviderIds(
				{ GOOGLE_CLIENT_ID: "g", GOOGLE_CLIENT_SECRET: "  " },
				{ hasApple: false },
			),
		).toEqual([]);
	});

	test("IGDB's TWITCH_CLIENT_ID does not turn on Twitch login", () => {
		const env = {
			TWITCH_CLIENT_ID: "igdb",
			TWITCH_CLIENT_SECRET: "igdb-secret",
		} as SocialProviderEnv;
		expect(enabledSocialProviderIds(env, { hasApple: false })).toEqual([]);
	});
});

describe("buildOAuthSocialProviders", () => {
	test("maps Twitch auth keys and leaves Discord scope at the defaults", () => {
		const providers = buildOAuthSocialProviders(allKeys);
		expect(providers.twitch).toEqual({ clientId: "t", clientSecret: "ts" });
		expect(providers.discord).toEqual({ clientId: "d", clientSecret: "ds" });
		expect(Object.keys(providers).sort()).toEqual([
			"discord",
			"github",
			"google",
			"twitch",
			"twitter",
		]);
	});
});

describe("discordScopeGrantsGuildJoin", () => {
	test("detects guilds.join in comma or space separated scopes", () => {
		expect(discordScopeGrantsGuildJoin("identify,email,guilds.join")).toBe(
			true,
		);
		expect(discordScopeGrantsGuildJoin("identify guilds.join")).toBe(true);
	});

	test("is false for sign-in-only scopes or missing scope", () => {
		expect(discordScopeGrantsGuildJoin("identify,email")).toBe(false);
		expect(discordScopeGrantsGuildJoin(null)).toBe(false);
		expect(discordScopeGrantsGuildJoin(undefined)).toBe(false);
	});
});

describe("signInProviderIds", () => {
	test("adds Steam after the OAuth providers, even with none configured", () => {
		expect(signInProviderIds([])).toEqual(["steam"]);
		expect(signInProviderIds(["google", "discord"])).toEqual([
			"google",
			"discord",
			"steam",
		]);
	});
});
