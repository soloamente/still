"use client";

import { MeAppearanceSettings } from "@/components/profile/me-appearance-settings";
import { MeProfileAccentPicker } from "@/components/profile/me-profile-accent-picker";
import { useSettingsForm } from "@/components/profile/settings-form-context";
import {
	CastPreview,
	PortraitPreview,
	PosterNeighborsPreview,
} from "@/components/profile/settings-picture-previews";
import {
	SettingsGroup,
	SettingsPage,
	SettingsSwitchRow,
} from "@/components/profile/settings-rows";
import { profilePatronAvatarImageUrl } from "@/lib/profile-avatar";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";

/** The color area fires on every pixel of a drag; one request once it rests. */
const ACCENT_SETTLE_MS = 600;

/** Settings → Appearance: theme, profile color, pictures, motion and sound. */
export function SettingsAppearanceSection() {
	const { profile, isPro, values, setValue, setValues } = useSettingsForm();
	const prefersReducedMotion = usePrefersReducedMotion();

	return (
		<SettingsPage>
			<SettingsGroup
				title="Theme"
				description="Each one is a mood. Calm is where everyone starts."
				className="p-3 sm:p-3"
			>
				<MeAppearanceSettings
					appTheme={values.appTheme}
					onAppThemeChange={(next) => setValue("appTheme", next)}
				/>
			</SettingsGroup>

			<SettingsGroup
				title="Profile color"
				description="Tints your page for everyone who visits it."
				className="p-3 sm:p-3"
			>
				<MeProfileAccentPicker
					value={values.profileAccent}
					onChange={(next) =>
						setValue("profileAccent", next, { settleMs: ACCENT_SETTLE_MS })
					}
					locked={!isPro}
				/>
			</SettingsGroup>

			<SettingsGroup
				title="Pictures"
				description="Black and white until you point at them."
			>
				<SettingsSwitchRow
					leading={
						<PortraitPreview
							src={
								profile.hasAvatar
									? profilePatronAvatarImageUrl(profile.handle)
									: null
							}
							on={values.profilePortraitGrayscaleUntilHover}
						/>
					}
					title="My portrait"
					description="Visitors see your profile photo in black and white until they point at it."
					checked={values.profilePortraitGrayscaleUntilHover}
					onChange={(next) =>
						setValue("profilePortraitGrayscaleUntilHover", next)
					}
				/>
				<SettingsSwitchRow
					leading={
						<PosterNeighborsPreview on={values.catalogMonochromePeersOnHover} />
					}
					title="Posters around the one I point at"
					description="On the home catalogue, the other posters lose their color."
					checked={values.catalogMonochromePeersOnHover}
					onChange={(next) => setValue("catalogMonochromePeersOnHover", next)}
				/>
				<SettingsSwitchRow
					leading={<CastPreview on={values.castCrewMonochromeOnHover} />}
					title="Cast and crew"
					description="Portraits on film and show pages."
					checked={values.castCrewMonochromeOnHover}
					onChange={(next) => setValue("castCrewMonochromeOnHover", next)}
				/>
			</SettingsGroup>

			<SettingsGroup title="Motion and sound">
				<SettingsSwitchRow
					title="Smooth scrolling"
					description="Pages glide a little after the wheel stops. Leave it off on slower devices."
					checked={values.smoothScroll}
					onChange={(next) => setValue("smoothScroll", next)}
				/>
				<SettingsSwitchRow
					title="Sense audio (experimental)"
					description={
						prefersReducedMotion
							? "Your device asks for reduced motion, so sounds stay muted for now."
							: "Quiet cinema sounds. Nothing plays before you interact with the page."
					}
					checked={values.audioEnabled}
					onChange={(next) =>
						setValues({
							audioEnabled: next,
							audioAtmosphere: next,
							audioFeedback: next,
						})
					}
				/>
				{values.audioEnabled ? (
					<fieldset className="m-0 mb-3 rounded-2xl border-0 bg-card px-4 py-0.5">
						<legend className="sr-only">Sounds</legend>
						<SettingsSwitchRow
							title="Projector hum"
							description="Loops on film and show pages."
							checked={values.audioAtmosphere}
							onChange={(next) => setValue("audioAtmosphere", next)}
						/>
						<SettingsSwitchRow
							title="Logging and milestones"
							description="A reel clack when you log, and chimes for badges and streaks."
							checked={values.audioFeedback}
							onChange={(next) => setValue("audioFeedback", next)}
						/>
					</fieldset>
				) : null}
			</SettingsGroup>
		</SettingsPage>
	);
}
