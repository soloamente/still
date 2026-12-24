import { patronMeetsAdultAgeGate } from "@/lib/adult-content-age-gate";
import { type AppThemeClass, resolveAppThemeForPatron } from "@/lib/app-themes";
import { readCompanionWatchingEnabledPref } from "@/lib/companion-watching-pref";
import { normalizeProfileBirthDateYmd } from "@/lib/normalize-profile-birth-date";
import {
	buildNotificationPrefsPatch,
	type NotificationKind,
	PROFILE_PREF_NOTIFICATIONS,
	readNotificationPrefsFromProfile,
} from "@/lib/notification-preferences";
import {
	inferProfileAccentFromHex,
	PROFILE_PREF_PROFILE_ACCENT,
	type ProfileAccent,
	readProfileAccentPref,
} from "@/lib/profile-appearance";
import {
	PROFILE_PREF_AUDIO,
	readProfileAudioPreferences,
} from "@/lib/profile-audio-preferences";
import {
	PROFILE_PREF_APP_THEME,
	PROFILE_PREF_BLUR_NSFW_POSTERS,
	PROFILE_PREF_CAST_CREW_MONOCHROME_ON_HOVER,
	PROFILE_PREF_CATALOG_MONOCHROME_PEERS_ON_HOVER,
	PROFILE_PREF_CATALOG_TMDB_LANGUAGE,
	PROFILE_PREF_CATALOG_TMDB_WATCH_REGION,
	PROFILE_PREF_COMPANION_WATCHING_ENABLED,
	PROFILE_PREF_DISCORD_ACTIVITY_ENABLED,
	PROFILE_PREF_GAME_STORE_REGION,
	PROFILE_PREF_INTEGRATIONS,
	PROFILE_PREF_PRIVACY_PRESENCE_VISIBILITY,
	PROFILE_PREF_PROFILE_PORTRAIT_GRAYSCALE_UNTIL_HOVER,
	PROFILE_PREF_REVIEW_TRANSLATION_LANGUAGE,
	PROFILE_PREF_SHOW_ADULT_CONTENT,
	PROFILE_PREF_SHOW_BIRTH_DATE_ON_PROFILE,
	PROFILE_PREF_SMOOTH_SCROLL,
	PROFILE_PREF_STEAM_PUBLISH_REVIEW_ON_LOG,
	PROFILE_PREF_WATCHLIST_STREAMING_ALERTS,
	type ProfilePresenceVisibilityPref,
	readAppThemePref,
	readBlurNsfwPostersPref,
	readCastCrewMonochromeOnHoverPref,
	readCatalogMonochromePeersOnHoverPref,
	readCatalogTmdbLanguagePref,
	readCatalogTmdbWatchRegionPref,
	readDiscordActivityEnabledPref,
	readGameStoreRegionPref,
	readProfilePortraitGrayscaleUntilHoverPref,
	readProfilePresenceVisibilityPref,
	readReviewTranslationLanguagePref,
	readShowAdultContentPref,
	readShowBirthDateOnProfilePref,
	readSmoothScrollPref,
	readSteamPublishReviewOnLogPref,
	readWatchlistStreamingAlertsPref,
} from "@/lib/profile-preferences";

/** Settings that save the moment they change. Typed text and photos do not live here. */
export type SettingsValues = {
	isPrivate: boolean;
	birthDate: string;
	showBirthDateOnProfile: boolean;
	presenceVisibility: ProfilePresenceVisibilityPref;
	discordActivityEnabled: boolean;
	companionWatchingEnabled: boolean;
	steamPublishReviewOnLog: boolean;
	/** ISO country, or `""` while prices follow the watch region. */
	gameStoreRegion: string;
	audioEnabled: boolean;
	audioAtmosphere: boolean;
	audioFeedback: boolean;
	smoothScroll: boolean;
	castCrewMonochromeOnHover: boolean;
	profilePortraitGrayscaleUntilHover: boolean;
	catalogMonochromePeersOnHover: boolean;
	/** ISO country, `"ALL"`, or `""` when not chosen yet. */
	catalogTmdbWatchRegion: string;
	/** `""` follows the watch region. */
	catalogTmdbLanguage: string;
	/** `""` follows the browser. */
	reviewTranslationLanguage: string;
	watchlistStreamingAlerts: boolean;
	showAdultContent: boolean;
	blurNsfwPosters: boolean;
	appTheme: AppThemeClass;
	profileAccent: ProfileAccent | null;
	notificationPrefs: Record<NotificationKind, boolean>;
};

export type SettingsValueKey = keyof SettingsValues;

export type SettingsValuesProfileInput = {
	isPrivate: boolean;
	birthDate?: string | null;
	accentColor?: string | null;
	preferences?: Record<string, unknown> | null;
};

/** The saved value of every instant setting, as the server last sent it. */
export function readSettingsValues(
	profile: SettingsValuesProfileInput,
	isPro: boolean,
): SettingsValues {
	const preferences = profile.preferences ?? null;
	const audio = readProfileAudioPreferences(preferences);
	const birthDate = normalizeProfileBirthDateYmd(profile.birthDate) ?? "";
	return {
		isPrivate: Boolean(profile.isPrivate),
		birthDate,
		showBirthDateOnProfile: readShowBirthDateOnProfilePref(preferences),
		presenceVisibility: readProfilePresenceVisibilityPref(preferences),
		discordActivityEnabled: readDiscordActivityEnabledPref(preferences),
		companionWatchingEnabled: readCompanionWatchingEnabledPref(preferences),
		steamPublishReviewOnLog: readSteamPublishReviewOnLogPref(preferences),
		gameStoreRegion: readGameStoreRegionPref(preferences),
		audioEnabled: audio.enabled,
		audioAtmosphere: audio.atmosphere,
		audioFeedback: audio.feedback,
		smoothScroll: readSmoothScrollPref(preferences),
		castCrewMonochromeOnHover: readCastCrewMonochromeOnHoverPref(preferences),
		profilePortraitGrayscaleUntilHover:
			readProfilePortraitGrayscaleUntilHoverPref(preferences),
		catalogMonochromePeersOnHover:
			readCatalogMonochromePeersOnHoverPref(preferences),
		catalogTmdbWatchRegion: readCatalogTmdbWatchRegionPref(preferences) ?? "",
		catalogTmdbLanguage: readCatalogTmdbLanguagePref(preferences) ?? "",
		reviewTranslationLanguage:
			readReviewTranslationLanguagePref(preferences) ?? "",
		watchlistStreamingAlerts: readWatchlistStreamingAlertsPref(preferences),
		// The server ignores the setting without a date of birth of 18 or more.
		showAdultContent:
			readShowAdultContentPref(preferences) &&
			patronMeetsAdultAgeGate(birthDate),
		blurNsfwPosters: readBlurNsfwPostersPref(preferences),
		appTheme: resolveAppThemeForPatron(readAppThemePref(preferences), isPro),
		profileAccent:
			readProfileAccentPref(preferences) ??
			inferProfileAccentFromHex(profile.accentColor),
		notificationPrefs: readNotificationPrefsFromProfile(preferences),
	};
}

export type SettingsPatchBody = {
	isPrivate?: boolean;
	birthDate?: string | null;
	preferences?: Record<string, unknown>;
};

/** Settings stored one-to-one under a `preferences` key. */
const FLAT_PREFERENCE_KEYS = {
	showBirthDateOnProfile: PROFILE_PREF_SHOW_BIRTH_DATE_ON_PROFILE,
	gameStoreRegion: PROFILE_PREF_GAME_STORE_REGION,
	smoothScroll: PROFILE_PREF_SMOOTH_SCROLL,
	castCrewMonochromeOnHover: PROFILE_PREF_CAST_CREW_MONOCHROME_ON_HOVER,
	profilePortraitGrayscaleUntilHover:
		PROFILE_PREF_PROFILE_PORTRAIT_GRAYSCALE_UNTIL_HOVER,
	catalogMonochromePeersOnHover: PROFILE_PREF_CATALOG_MONOCHROME_PEERS_ON_HOVER,
	catalogTmdbWatchRegion: PROFILE_PREF_CATALOG_TMDB_WATCH_REGION,
	catalogTmdbLanguage: PROFILE_PREF_CATALOG_TMDB_LANGUAGE,
	reviewTranslationLanguage: PROFILE_PREF_REVIEW_TRANSLATION_LANGUAGE,
	watchlistStreamingAlerts: PROFILE_PREF_WATCHLIST_STREAMING_ALERTS,
	showAdultContent: PROFILE_PREF_SHOW_ADULT_CONTENT,
	blurNsfwPosters: PROFILE_PREF_BLUR_NSFW_POSTERS,
	appTheme: PROFILE_PREF_APP_THEME,
	profileAccent: PROFILE_PREF_PROFILE_ACCENT,
} as const satisfies Partial<Record<SettingsValueKey, string>>;

function nestedPreference(
	preferences: Record<string, unknown> | null | undefined,
	key: string,
): Record<string, unknown> {
	const raw = preferences?.[key];
	return raw && typeof raw === "object" && !Array.isArray(raw)
		? (raw as Record<string, unknown>)
		: {};
}

/**
 * PATCH body holding only what changed. The server merges `preferences` one level
 * deep, so sending untouched keys from page load would undo saves made since.
 * Nested groups the server replaces whole (`privacy`, `steam`) keep their siblings.
 */
export function buildSettingsPatch(
	changes: Partial<SettingsValues>,
	storedPreferences: Record<string, unknown> | null | undefined,
): SettingsPatchBody {
	const preferences: Record<string, unknown> = {};
	for (const [key, preferenceKey] of Object.entries(FLAT_PREFERENCE_KEYS)) {
		if (key in changes) {
			preferences[preferenceKey] = changes[key as SettingsValueKey];
		}
	}
	if (changes.presenceVisibility !== undefined) {
		preferences.privacy = {
			...nestedPreference(storedPreferences, "privacy"),
			[PROFILE_PREF_PRIVACY_PRESENCE_VISIBILITY]: changes.presenceVisibility,
		};
	}
	if (changes.steamPublishReviewOnLog !== undefined) {
		preferences.steam = {
			...nestedPreference(storedPreferences, "steam"),
			[PROFILE_PREF_STEAM_PUBLISH_REVIEW_ON_LOG]:
				changes.steamPublishReviewOnLog,
		};
	}

	// The server deep-merges these two groups, so partial objects are safe.
	const integrations = {
		...(changes.discordActivityEnabled !== undefined && {
			[PROFILE_PREF_DISCORD_ACTIVITY_ENABLED]: changes.discordActivityEnabled,
		}),
		...(changes.companionWatchingEnabled !== undefined && {
			[PROFILE_PREF_COMPANION_WATCHING_ENABLED]:
				changes.companionWatchingEnabled,
		}),
	};
	if (Object.keys(integrations).length > 0) {
		preferences[PROFILE_PREF_INTEGRATIONS] = integrations;
	}
	const audio = {
		...(changes.audioEnabled !== undefined && {
			enabled: changes.audioEnabled,
		}),
		...(changes.audioAtmosphere !== undefined && {
			atmosphere: changes.audioAtmosphere,
		}),
		...(changes.audioFeedback !== undefined && {
			feedback: changes.audioFeedback,
		}),
	};
	if (Object.keys(audio).length > 0) preferences[PROFILE_PREF_AUDIO] = audio;

	if (changes.notificationPrefs !== undefined) {
		preferences[PROFILE_PREF_NOTIFICATIONS] = buildNotificationPrefsPatch(
			changes.notificationPrefs,
		);
	}

	return {
		...(changes.isPrivate !== undefined && { isPrivate: changes.isPrivate }),
		...(changes.birthDate !== undefined && {
			birthDate: changes.birthDate === "" ? null : changes.birthDate,
		}),
		...(Object.keys(preferences).length > 0 && { preferences }),
	};
}

/** Same stored value, comparing the notification map by its entries. */
export function settingsValueEquals(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) return true;
	if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
	const left = a as Record<string, unknown>;
	const right = b as Record<string, unknown>;
	const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
	return [...keys].every((key) => Object.is(left[key], right[key]));
}

/** Names used in "Couldn't save …" when one setting fails. */
const SETTINGS_VALUE_NAMES: Record<SettingsValueKey, string> = {
	isPrivate: "your profile visibility",
	birthDate: "your date of birth",
	showBirthDateOnProfile: "your birthday setting",
	presenceVisibility: "your online status setting",
	discordActivityEnabled: "your Discord setting",
	companionWatchingEnabled: "your watching setting",
	steamPublishReviewOnLog: "your Steam setting",
	gameStoreRegion: "your game store region",
	audioEnabled: "your sound setting",
	audioAtmosphere: "your sound setting",
	audioFeedback: "your sound setting",
	smoothScroll: "your scrolling setting",
	castCrewMonochromeOnHover: "your picture setting",
	profilePortraitGrayscaleUntilHover: "your picture setting",
	catalogMonochromePeersOnHover: "your picture setting",
	catalogTmdbWatchRegion: "your watch region",
	catalogTmdbLanguage: "your catalogue language",
	reviewTranslationLanguage: "your review language",
	watchlistStreamingAlerts: "your streaming alerts",
	showAdultContent: "your adult content setting",
	blurNsfwPosters: "your poster blur setting",
	appTheme: "your theme",
	profileAccent: "your profile accent",
	notificationPrefs: "your notification settings",
};

export function settingsSaveFailedMessage(
	keys: readonly SettingsValueKey[],
): string {
	const names = new Set(keys.map((key) => SETTINGS_VALUE_NAMES[key]));
	const [only] = names;
	const subject = names.size === 1 && only ? only : "your settings";
	return `Couldn't save ${subject}. Try again.`;
}
