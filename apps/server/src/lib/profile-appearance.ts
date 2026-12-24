/** Server mirror of web `profile-appearance` — ids only, no UI imports. */

export const PROFILE_PREF_PROFILE_ACCENT = "profileAccent" as const;
export const PROFILE_PREF_BANNER_FRAME = "bannerFrame" as const;

export const PROFILE_ACCENT_IDS = [
	"coral",
	"amber",
	"moss",
	"jade",
	"lagoon",
	"cobalt",
	"violet",
	"rose",
	"slate",
] as const;
export type ProfileAccentId = (typeof PROFILE_ACCENT_IDS)[number];

/** Near-identical oranges from the first set; a saved one now counts as no accent. */
const RETIRED_PROFILE_ACCENT_IDS: readonly unknown[] = ["desert", "copper"];

/** `null` is how a client removes the accent: PATCH merges preferences, so leaving the key out keeps it. */
export function isUnsetProfileAccent(value: unknown): boolean {
	return value === null || RETIRED_PROFILE_ACCENT_IDS.includes(value);
}

export const PROFILE_BANNER_FRAME_IDS = [
	"none",
	"cinema",
	"editorial",
] as const;
export type ProfileBannerFrameId = (typeof PROFILE_BANNER_FRAME_IDS)[number];

const PROFILE_ACCENT_HEX: Record<ProfileAccentId, string> = {
	coral: "#d9533f",
	amber: "#c98a1b",
	moss: "#7a9a3a",
	jade: "#2f9e77",
	lagoon: "#2596ad",
	cobalt: "#4a72d8",
	violet: "#8a5fd6",
	rose: "#cf4f86",
	slate: "#8b9aab",
};

export function isProfileAccentId(value: unknown): value is ProfileAccentId {
	return (
		typeof value === "string" &&
		(PROFILE_ACCENT_IDS as readonly string[]).includes(value)
	);
}

/** A color the patron mixed, always written `#rrggbb`. */
export type CustomProfileAccent = `#${string}`;
export type ProfileAccent = ProfileAccentId | CustomProfileAccent;

const CUSTOM_ACCENT = /^#[0-9a-f]{6}$/i;

export function isCustomProfileAccent(
	value: unknown,
): value is CustomProfileAccent {
	return typeof value === "string" && CUSTOM_ACCENT.test(value);
}

export function isProfileAccent(value: unknown): value is ProfileAccent {
	return isProfileAccentId(value) || isCustomProfileAccent(value);
}

export function isProfileBannerFrameId(
	value: unknown,
): value is ProfileBannerFrameId {
	return (
		typeof value === "string" &&
		(PROFILE_BANNER_FRAME_IDS as readonly string[]).includes(value)
	);
}

export function profileAccentHex(accent: ProfileAccent): string {
	return isCustomProfileAccent(accent) ? accent : PROFILE_ACCENT_HEX[accent];
}
