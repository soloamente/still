import { afterEach, describe, expect, test } from "bun:test";

import { companionDiscordHelperUrl } from "./companion-store-urls";

const KEY = "NEXT_PUBLIC_COMPANION_DISCORD_HELPER_URL";
const original = process.env[KEY];

afterEach(() => {
	if (original === undefined) delete process.env[KEY];
	else process.env[KEY] = original;
});

describe("companionDiscordHelperUrl", () => {
	test("defaults to the helper published in public/downloads", () => {
		delete process.env[KEY];
		expect(companionDiscordHelperUrl()).toBe(
			"/downloads/sense-discord-helper.exe",
		);
		process.env[KEY] = "   ";
		expect(companionDiscordHelperUrl()).toBe(
			"/downloads/sense-discord-helper.exe",
		);
	});

	test("an override can point at another host", () => {
		process.env[KEY] = " https://cdn.example/sense-discord-helper.exe ";
		expect(companionDiscordHelperUrl()).toBe(
			"https://cdn.example/sense-discord-helper.exe",
		);
	});
});
