"use client";

import { useRouter } from "next/navigation";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";

import { useAppThemeShell } from "@/components/app/app-theme-shell";
import { useCinematicAudio } from "@/components/cinema/sound-provider";
import { useSmoothScrollPreference } from "@/components/lenis-provider";
import type {
	SetSettingsValue,
	SettingsProfile,
} from "@/components/profile/settings-form-context";
import { patronMeetsAdultAgeGate } from "@/lib/adult-content-age-gate";
import { api } from "@/lib/api";
import {
	EMAIL_VERIFICATION_TOAST,
	isEmailVerificationRequiredError,
} from "@/lib/email-verification-error";
import { readProfileAudioPreferences } from "@/lib/profile-audio-preferences";
import {
	createSettingsSaveQueue,
	type SettingsSaveQueue,
} from "@/lib/settings-save-queue";
import {
	buildSettingsPatch,
	readSettingsValues,
	type SettingsValueKey,
	type SettingsValues,
	settingsSaveFailedMessage,
	settingsValueEquals,
} from "@/lib/settings-values";
import { toast } from "@/lib/toast";
import { invalidateCastCrewMonochromePrefCache } from "@/lib/use-cast-crew-monochrome-pref";
import { invalidateCatalogTmdbLanguageCache } from "@/lib/use-catalog-tmdb-language";
import { invalidateReviewTranslationLanguageCache } from "@/lib/use-review-translation-language";
import { clearSearchDialogGenreCache } from "@/lib/use-search-dialog-genres";

class EmailUnverifiedError extends Error {}

type Changes = Partial<SettingsValues>;

function withoutKeys(changes: Changes, keys: readonly string[]): Changes {
	return Object.fromEntries(
		Object.entries(changes).filter(([key]) => !keys.includes(key)),
	);
}

/**
 * Settings that save as they change: shown at once, sent through one queue, and
 * put back with a Retry toast when the server refuses.
 */
export function useSettingsValues(
	profile: SettingsProfile,
	isPro: boolean,
): {
	values: SettingsValues;
	setValue: SetSettingsValue;
	setValues: (changes: Changes, options?: { settleMs?: number }) => void;
} {
	const router = useRouter();
	const { applyThemeSelection } = useAppThemeShell();
	const { setAudioPreferences } = useCinematicAudio();
	const { setSmoothScrollEnabled } = useSmoothScrollPreference();

	// Saved in this visit; wins over `profile`, which is stale until the refresh lands.
	const [saved, setSaved] = useState<Changes>({});
	// Shown but not confirmed yet.
	const [unconfirmed, setUnconfirmed] = useState<Changes>({});
	const values = useMemo(
		() => ({
			...readSettingsValues(profile, isPro),
			...saved,
			...unconfirmed,
		}),
		[profile, isPro, saved, unconfirmed],
	);
	// Two toggles in one frame must both build on the newest values.
	const latestRef = useRef(values);
	useLayoutEffect(() => {
		latestRef.current = values;
	}, [values]);

	const applySaved = (changes: Changes) => {
		if (
			"audioEnabled" in changes ||
			"audioAtmosphere" in changes ||
			"audioFeedback" in changes
		) {
			setAudioPreferences({
				...readProfileAudioPreferences(profile.preferences ?? null),
				enabled: latestRef.current.audioEnabled,
				atmosphere: latestRef.current.audioAtmosphere,
				feedback: latestRef.current.audioFeedback,
			});
		}
		if (changes.smoothScroll !== undefined) {
			setSmoothScrollEnabled(changes.smoothScroll);
		}
		if (changes.castCrewMonochromeOnHover !== undefined) {
			invalidateCastCrewMonochromePrefCache(changes.castCrewMonochromeOnHover);
		}
		if (
			"catalogTmdbLanguage" in changes ||
			"catalogTmdbWatchRegion" in changes
		) {
			invalidateCatalogTmdbLanguageCache();
			clearSearchDialogGenreCache();
		}
		if ("reviewTranslationLanguage" in changes) {
			invalidateReviewTranslationLanguageCache();
		}
	};

	const handlers = {
		send: async (changes: Changes) => {
			const res = await api.api.profiles.me.patch(
				buildSettingsPatch(changes, profile.preferences),
			);
			if (!res.error) return;
			throw isEmailVerificationRequiredError(res.error.value)
				? new EmailUnverifiedError()
				: new Error(`Settings save failed (${res.error.status})`);
		},
		onSaved: (changes: Changes) => {
			setSaved((prev) => ({ ...prev, ...changes }));
			setUnconfirmed((prev) =>
				withoutKeys(
					prev,
					Object.keys(changes).filter((key) =>
						settingsValueEquals(
							prev[key as SettingsValueKey],
							changes[key as SettingsValueKey],
						),
					),
				),
			);
			applySaved(changes);
		},
		onFailed: (changes: Changes, error: unknown) => {
			const keys = Object.keys(changes) as SettingsValueKey[];
			setUnconfirmed((prev) => withoutKeys(prev, keys));
			const before = { ...readSettingsValues(profile, isPro), ...saved };
			if (changes.appTheme) applyThemeSelection(before.appTheme);
			if (error instanceof EmailUnverifiedError) {
				toast.error(EMAIL_VERIFICATION_TOAST);
				return;
			}
			console.error("[settings] save failed", error);
			toast.failed(settingsSaveFailedMessage(keys), () => {
				if (changes.appTheme) applyThemeSelection(changes.appTheme);
				setValuesRef.current(changes);
			});
		},
		onIdle: () => router.refresh(),
	};
	const handlersRef = useRef(handlers);
	useLayoutEffect(() => {
		handlersRef.current = handlers;
	});

	const [queue] = useState<SettingsSaveQueue<SettingsValues>>(() =>
		createSettingsSaveQueue<SettingsValues>({
			send: (changes) => handlersRef.current.send(changes),
			onSaved: (changes) => handlersRef.current.onSaved(changes),
			onFailed: (changes, error) =>
				handlersRef.current.onFailed(changes, error),
			onIdle: () => handlersRef.current.onIdle(),
		}),
	);
	useEffect(() => () => queue.flush(), [queue]);

	const setValues = useCallback(
		(requested: Changes, options?: { settleMs?: number }) => {
			if (
				requested.birthDate &&
				!patronMeetsAdultAgeGate(requested.birthDate)
			) {
				toast.error("You must be at least 18 years old.");
				return;
			}
			const changes: Changes = {
				...requested,
				// Adult content needs a date of birth; the server drops it with the date.
				...(requested.birthDate === "" && { showAdultContent: false }),
			};
			latestRef.current = { ...latestRef.current, ...changes };
			setUnconfirmed((prev) => ({ ...prev, ...changes }));
			queue.add(changes, options?.settleMs);
		},
		[queue],
	);
	const setValuesRef = useRef(setValues);

	const setValue = useCallback<SetSettingsValue>(
		(key, value, options) => {
			if (settingsValueEquals(latestRef.current[key], value)) return;
			setValues({ [key]: value } as Changes, options);
		},
		[setValues],
	);

	return { values, setValue, setValues };
}
