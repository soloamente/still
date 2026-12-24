import { describe, expect, test } from "bun:test";

import {
	pathBehindSettings,
	readSettingsDepth,
	settingsHistoryState,
} from "./settings-overlay";

describe("pathBehindSettings", () => {
	test("rebuilds the address of the page Settings opened over", () => {
		expect(pathBehindSettings("/me/settings/privacy", ["movies", "550"])).toBe(
			"/movies/550",
		);
	});
	test("skips route groups", () => {
		expect(pathBehindSettings("/me/settings", ["(lobby)", "home"])).toBe(
			"/home",
		);
	});
	test("is null when Settings is the page itself", () => {
		expect(
			pathBehindSettings("/me/settings/data", ["me", "settings", "data"]),
		).toBeNull();
	});
	test("is null once Settings is closed", () => {
		expect(pathBehindSettings("/home", ["home"])).toBeNull();
		expect(pathBehindSettings("/members", ["members"])).toBeNull();
	});
});

describe("settings history depth", () => {
	test("round-trips", () => {
		expect(readSettingsDepth(settingsHistoryState(2))).toBe(2);
	});
	test("treats an entry from a plain link as the first one", () => {
		expect(readSettingsDepth(null)).toBe(0);
		expect(readSettingsDepth({ __NA: true })).toBe(0);
		expect(readSettingsDepth({ stillSettingsDepth: "3" })).toBe(0);
	});
});
