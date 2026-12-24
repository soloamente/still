"use client";

import { Input } from "@still/ui/components/input";
import { Textarea } from "@still/ui/components/textarea";
import { BirthDatePicker } from "@/components/profile/birth-date-picker";
import {
	MeFormField,
	meFieldControlClass,
} from "@/components/profile/me-form-field";
import { ProfileMediaCustomizer } from "@/components/profile/profile-media-customizer";
import { useSettingsForm } from "@/components/profile/settings-form-context";
import { SETTINGS_TEXT_MAX_LENGTH } from "@/components/profile/settings-form-dirty";
import {
	SettingsGroup,
	SettingsPage,
	SettingsRow,
} from "@/components/profile/settings-rows";
import { CharacterRing } from "@/components/ui/character-ring";

/** What visitors read under the portrait, following the fields as they are typed. */
function ProfileTextPreview() {
	const { profile, draft } = useSettingsForm();
	const details = [
		draft.pronouns,
		draft.location,
		draft.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""),
	].filter((part) => part.trim());

	return (
		<div className="flex flex-col items-center gap-1">
			<p className="max-w-full truncate font-semibold text-2xl text-foreground tracking-tight">
				{draft.displayName.trim() || profile.handle}
			</p>
			<p className="max-w-full truncate text-muted-foreground text-sm">
				{[`@${profile.handle}`, ...details].join(" · ")}
			</p>
			{draft.bio.trim() ? (
				<p className="mt-2 line-clamp-3 whitespace-pre-line text-pretty text-foreground/85 text-sm leading-relaxed">
					{draft.bio.trim()}
				</p>
			) : null}
		</div>
	);
}

/** Settings → Profile: photos, public text, date of birth. */
export function SettingsProfileSection() {
	const {
		profile,
		isPro,
		draft,
		setDraftField,
		formRef,
		onSubmit,
		saving,
		values,
		setValue,
	} = useSettingsForm();

	return (
		<SettingsPage>
			<ProfileMediaCustomizer
				handle={profile.handle}
				bannerUrl={profile.bannerUrl ?? null}
				hasAvatar={Boolean(profile.hasAvatar)}
				isPro={isPro}
				disabled={saving}
			>
				<ProfileTextPreview />
			</ProfileMediaCustomizer>

			<SettingsGroup
				title="About you"
				description="Shown on your public page."
				className="py-5 sm:py-6"
			>
				<form
					ref={formRef}
					onSubmit={onSubmit}
					className="grid gap-5 sm:grid-cols-2"
				>
					<MeFormField id="displayName" label="Name">
						<Input
							id="displayName"
							value={draft.displayName}
							onChange={(e) => setDraftField("displayName", e.target.value)}
							required
							autoComplete="name"
							maxLength={SETTINGS_TEXT_MAX_LENGTH.displayName}
							className={meFieldControlClass()}
						/>
					</MeFormField>
					<MeFormField id="pronouns" label="Pronouns">
						<Input
							id="pronouns"
							value={draft.pronouns}
							onChange={(e) => setDraftField("pronouns", e.target.value)}
							maxLength={SETTINGS_TEXT_MAX_LENGTH.pronouns}
							className={meFieldControlClass()}
						/>
					</MeFormField>
					<MeFormField id="location" label="Location">
						<Input
							id="location"
							value={draft.location}
							onChange={(e) => setDraftField("location", e.target.value)}
							maxLength={SETTINGS_TEXT_MAX_LENGTH.location}
							className={meFieldControlClass()}
						/>
					</MeFormField>
					<MeFormField id="website" label="Website">
						<Input
							id="website"
							type="url"
							value={draft.website}
							onChange={(e) => setDraftField("website", e.target.value)}
							placeholder="https://"
							maxLength={SETTINGS_TEXT_MAX_LENGTH.website}
							className={meFieldControlClass()}
						/>
					</MeFormField>
					<MeFormField id="bio" label="Bio" className="sm:col-span-2">
						<Textarea
							id="bio"
							rows={4}
							value={draft.bio}
							onChange={(e) => setDraftField("bio", e.target.value)}
							maxLength={SETTINGS_TEXT_MAX_LENGTH.bio}
							aria-describedby="bio-count"
							className={meFieldControlClass("min-h-32 resize-y py-3")}
						/>
						<CharacterRing
							id="bio-count"
							length={draft.bio.length}
							limit={SETTINGS_TEXT_MAX_LENGTH.bio}
						/>
					</MeFormField>
					{/* Enter in a field saves; the visible Save is the floating bar. */}
					<button type="submit" className="hidden" tabIndex={-1}>
						Save profile
					</button>
				</form>
			</SettingsGroup>

			<SettingsGroup title="Age">
				<SettingsRow
					title="Date of birth"
					description="Confirms your age for 18+ titles. Nobody sees the year."
					stacked
				>
					<div className="w-full sm:w-60">
						<label htmlFor="birthDate" className="sr-only">
							Date of birth
						</label>
						<BirthDatePicker
							id="birthDate"
							value={values.birthDate}
							onChange={(next) => setValue("birthDate", next)}
						/>
					</div>
				</SettingsRow>
			</SettingsGroup>
		</SettingsPage>
	);
}
