"use client";

import { EarthGlyph18 } from "@still/ui/icons/nucleo-ui/EarthGlyph18";

import { useEffect, useState } from "react";

import { PlanFeatureGate } from "@/components/plans/plan-feature-gate";
import { AdultContentEnableDialog } from "@/components/profile/adult-content-enable-dialog";
import { useSettingsForm } from "@/components/profile/settings-form-context";
import {
	SettingsGroup,
	SettingsPage,
	SettingsSwitchRow,
} from "@/components/profile/settings-rows";
import {
	type SettingsSelectOption,
	SettingsSelectRow,
} from "@/components/profile/settings-select-row";
import { CountryFlagIcon } from "@/components/ui/country-flag-icon";
import { patronMeetsAdultAgeGate } from "@/lib/adult-content-age-gate";
import { CATALOG_TMDB_LANGUAGE_OPTIONS } from "@/lib/catalog-tmdb-language";
import { CATALOG_WATCH_REGION_OPTIONS } from "@/lib/catalog-watch-region-options";
import {
	normalizeReviewTranslationLanguage,
	REVIEW_TRANSLATION_LANGUAGE_OPTIONS,
	reviewLanguageDisplayName,
} from "@/lib/review-translation-language";

function countryFlag(region: string) {
	return <CountryFlagIcon countryCode={region} size={20} className="size-5" />;
}

const COUNTRY_OPTIONS: readonly SettingsSelectOption[] =
	CATALOG_WATCH_REGION_OPTIONS.map((option) => ({
		...option,
		icon: countryFlag(option.value),
	}));

const WATCH_REGION_OPTIONS: readonly SettingsSelectOption[] = [
	{
		value: "ALL",
		label: "All countries",
		icon: <EarthGlyph18 aria-hidden className="size-5" />,
	},
	...COUNTRY_OPTIONS,
];

const CATALOGUE_LANGUAGE_OPTIONS: readonly SettingsSelectOption[] = [
	{ value: "", label: "Same as watch region" },
	...CATALOG_TMDB_LANGUAGE_OPTIONS,
];

/** Follow-the-browser option, named once the browser language is known. */
function useReviewLanguageOptions(
	saved: string,
): readonly SettingsSelectOption[] {
	const [browserLanguage, setBrowserLanguage] = useState<string | null>(null);
	useEffect(() => {
		const tag = normalizeReviewTranslationLanguage(navigator.language);
		setBrowserLanguage(tag ? reviewLanguageDisplayName(tag) : null);
	}, []);
	const isListed = REVIEW_TRANSLATION_LANGUAGE_OPTIONS.some(
		(option) => option.value === saved,
	);
	return [
		{
			value: "",
			label: browserLanguage
				? `Match my browser (${browserLanguage})`
				: "Match my browser",
		},
		...(saved && !isListed
			? [{ value: saved, label: reviewLanguageDisplayName(saved) }]
			: []),
		...REVIEW_TRANSLATION_LANGUAGE_OPTIONS,
	];
}

/** Settings → Catalogue: where you watch and buy, languages, 18+ titles. */
export function SettingsCatalogueSection() {
	const { values, setValue, setValues } = useSettingsForm();
	const [adultEnableOpen, setAdultEnableOpen] = useState(false);
	const reviewLanguageOptions = useReviewLanguageOptions(
		values.reviewTranslationLanguage,
	);
	const isUnderage =
		values.birthDate !== "" && !patronMeetsAdultAgeGate(values.birthDate);
	const watchRegion = values.catalogTmdbWatchRegion;
	const storeRegionPlaceholder =
		watchRegion && watchRegion !== "ALL"
			? "Same as watch region"
			: "Choose a country";

	return (
		<SettingsPage>
			<AdultContentEnableDialog
				open={adultEnableOpen}
				onOpenChange={setAdultEnableOpen}
				onConfirm={(birthDate) =>
					setValues({ birthDate, showAdultContent: true })
				}
			/>

			<SettingsGroup title="Where you watch and buy">
				<SettingsSelectRow
					title="Watch region"
					description="Decides streaming services and cinema dates. Cinema dates need one country."
					value={watchRegion}
					options={WATCH_REGION_OPTIONS}
					placeholder="Choose a country"
					onChange={(next) => setValue("catalogTmdbWatchRegion", next)}
				/>
				<SettingsSelectRow
					title="Game store region"
					description="Decides Steam and store prices on game pages."
					value={values.gameStoreRegion}
					options={COUNTRY_OPTIONS}
					placeholder={storeRegionPlaceholder}
					placeholderIcon={
						watchRegion && watchRegion !== "ALL"
							? countryFlag(watchRegion)
							: null
					}
					onChange={(next) => setValue("gameStoreRegion", next)}
				/>
				<PlanFeatureGate featureKey="watchlist_alerts">
					<SettingsSwitchRow
						title="Tell me when my watchlist is streaming"
						description="Checked every day in your watch region."
						checked={values.watchlistStreamingAlerts}
						onChange={(next) => setValue("watchlistStreamingAlerts", next)}
					/>
				</PlanFeatureGate>
			</SettingsGroup>

			<SettingsGroup title="Language">
				<SettingsSelectRow
					title="Catalogue language"
					description="Titles, genres and search tags."
					value={values.catalogTmdbLanguage}
					options={CATALOGUE_LANGUAGE_OPTIONS}
					onChange={(next) => setValue("catalogTmdbLanguage", next)}
				/>
				<SettingsSelectRow
					title="Translate reviews into"
					description="Reviews stay in their own language until you press Translate."
					value={values.reviewTranslationLanguage}
					options={reviewLanguageOptions}
					onChange={(next) => setValue("reviewTranslationLanguage", next)}
				/>
			</SettingsGroup>

			<SettingsGroup title="18+ titles">
				<SettingsSwitchRow
					title="Show adult content"
					description={
						isUnderage
							? "You must be 18 or older. Your date of birth is in Profile."
							: "Includes 18+ films, anime and games in search, the catalogue and your diary."
					}
					checked={values.showAdultContent}
					disabled={isUnderage}
					onChange={(next) => {
						if (next && !values.birthDate) {
							setAdultEnableOpen(true);
							return;
						}
						setValue("showAdultContent", next);
					}}
				/>
				<SettingsSwitchRow
					title="Blur NSFW posters"
					description="In search and the film, show and game catalogues. Press the eye on a poster to see it."
					checked={values.blurNsfwPosters}
					onChange={(next) => setValue("blurNsfwPosters", next)}
				/>
			</SettingsGroup>
		</SettingsPage>
	);
}
