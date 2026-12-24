import { describe, expect, test } from "bun:test";

import {
	buildSettingsPatch,
	readSettingsValues,
	settingsSaveFailedMessage,
	settingsValueEquals,
} from "@/lib/settings-values";

const PROFILE = { isPrivate: false, preferences: {} };

describe("buildSettingsPatch", () => {
	test("sends only the changed preference", () => {
		expect(
			buildSettingsPatch({ smoothScroll: true }, { appTheme: "x" }),
		).toEqual({ preferences: { smoothScroll: true } });
	});

	test("keeps siblings of groups the server replaces whole", () => {
		const stored = { privacy: { other: 1 }, steam: { id: "7" } };
		expect(
			buildSettingsPatch(
				{ presenceVisibility: "public", steamPublishReviewOnLog: true },
				stored,
			),
		).toEqual({
			preferences: {
				privacy: { other: 1, presenceVisibility: "public" },
				steam: { id: "7", publishReviewOnLog: true },
			},
		});
	});

	test("sends profile columns beside preferences", () => {
		expect(
			buildSettingsPatch(
				{ birthDate: "1990-01-02", showAdultContent: true },
				null,
			),
		).toEqual({
			birthDate: "1990-01-02",
			preferences: { showAdultContent: true },
		});
		expect(buildSettingsPatch({ isPrivate: false }, null)).toEqual({
			isPrivate: false,
		});
	});

	test("clears with null or an empty value instead of leaving the key out", () => {
		expect(
			buildSettingsPatch(
				{ birthDate: "", profileAccent: null, catalogTmdbLanguage: "" },
				null,
			),
		).toEqual({
			birthDate: null,
			preferences: { profileAccent: null, catalogTmdbLanguage: "" },
		});
	});

	test("every setting reads back what its patch stored", () => {
		const base = readSettingsValues(PROFILE, true);
		const changed = {
			...base,
			birthDate: "1990-01-02",
			isPrivate: true,
			showBirthDateOnProfile: true,
			presenceVisibility: "public" as const,
			discordActivityEnabled: false,
			companionWatchingEnabled: false,
			steamPublishReviewOnLog: true,
			gameStoreRegion: "IT",
			audioEnabled: true,
			audioAtmosphere: true,
			audioFeedback: false,
			smoothScroll: true,
			castCrewMonochromeOnHover: true,
			profilePortraitGrayscaleUntilHover: false,
			catalogMonochromePeersOnHover: true,
			catalogTmdbWatchRegion: "ALL",
			catalogTmdbLanguage: "it-IT",
			reviewTranslationLanguage: "it",
			watchlistStreamingAlerts: false,
			showAdultContent: true,
			blurNsfwPosters: false,
			appTheme: "theme-noir" as const,
			profileAccent: "#4a72d8" as const,
			notificationPrefs: { ...base.notificationPrefs, "chat.message": false },
		};
		const patch = buildSettingsPatch(changed, null);
		expect(
			readSettingsValues(
				{
					isPrivate: patch.isPrivate ?? false,
					birthDate: patch.birthDate,
					preferences: patch.preferences,
				},
				true,
			),
		).toEqual(changed);
	});
});

test("settingsValueEquals compares notification maps by entry", () => {
	expect(settingsValueEquals({ a: true }, { a: true })).toBe(true);
	expect(settingsValueEquals({ a: true }, { a: false })).toBe(false);
	expect(settingsValueEquals(null, "")).toBe(false);
});

test("a failed save names the setting, or all of them", () => {
	expect(settingsSaveFailedMessage(["catalogTmdbWatchRegion"])).toBe(
		"Couldn't save your watch region. Try again.",
	);
	expect(settingsSaveFailedMessage(["appTheme", "isPrivate"])).toBe(
		"Couldn't save your settings. Try again.",
	);
});

describe("adult content needs an age of 18 or more", () => {
	const preferences = { showAdultContent: true };
	test("is on with the setting and an adult date of birth", () => {
		const values = readSettingsValues(
			{ birthDate: "1990-01-02", preferences },
			false,
		);
		expect(values.showAdultContent).toBe(true);
	});
	test("reads as off without a date of birth, as the server treats it", () => {
		expect(readSettingsValues({ preferences }, false).showAdultContent).toBe(
			false,
		);
	});
});
