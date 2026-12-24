/** Typed profile text: the only Settings fields that wait for Save. */
export type SettingsTextDraft = {
	displayName: string;
	bio: string;
	pronouns: string;
	location: string;
	website: string;
};

export type SettingsTextField = keyof SettingsTextDraft;

export const SETTINGS_TEXT_FIELDS = [
	"displayName",
	"bio",
	"pronouns",
	"location",
	"website",
] as const satisfies readonly SettingsTextField[];

/** Longest value the profile endpoint accepts. */
export const SETTINGS_TEXT_MAX_LENGTH: Record<SettingsTextField, number> = {
	displayName: 60,
	bio: 600,
	pronouns: 30,
	location: 60,
	website: 200,
};

export function readSettingsTextDraft(
	profile: Partial<Record<SettingsTextField, string | null>>,
): SettingsTextDraft {
	return {
		displayName: (profile.displayName ?? "").trim(),
		bio: (profile.bio ?? "").trim(),
		pronouns: (profile.pronouns ?? "").trim(),
		location: (profile.location ?? "").trim(),
		website: (profile.website ?? "").trim(),
	};
}

/** Changed fields, trimmed. A cleared field is sent as `""` so it really clears. */
export function changedSettingsText(
	current: SettingsTextDraft,
	baseline: SettingsTextDraft,
): Partial<SettingsTextDraft> {
	return Object.fromEntries(
		SETTINGS_TEXT_FIELDS.filter(
			(field) => current[field].trim() !== baseline[field],
		).map((field) => [field, current[field].trim()]),
	);
}

/** True when typed text differs from the last save, or a photo is waiting. */
export function settingsFormIsDirty(
	current: SettingsTextDraft,
	baseline: SettingsTextDraft,
	hasPendingMedia: boolean,
): boolean {
	return (
		hasPendingMedia ||
		Object.keys(changedSettingsText(current, baseline)).length > 0
	);
}
