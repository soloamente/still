import { afterEach, describe, expect, test } from "bun:test";

import { companionDiscordHelperUrl } from "./companion-store-urls";

const KEY = "NEXT_PUBLIC_COMPANION_DISCORD_HELPER_URL";
const original = process.env[KEY];

afterEach(() => {
	if (original === undefined) delete process.env[KEY];
	else process.env[KEY] = original;
});

describe("companionDiscordHelperUrl", () => {
	test("stays hidden until a release is published", () => {
		delete process.env[KEY];
		expect(companionDiscordHelperUrl()).toBeNull();
		process.env[KEY] = "   ";
		expect(companionDiscordHelperUrl()).toBeNull();
	});

	test("returns the published download", () => {
		process.env[KEY] = " /downloads/sense-discord-helper.exe ";
		expect(companionDiscordHelperUrl()).toBe(
			"/downloads/sense-discord-helper.exe",
		);
	});
});
