export const PROFILE_PREF_PROFILE_ACCENT = "profileAccent" as const;
export const PROFILE_PREF_BANNER_FRAME = "bannerFrame" as const;

/** Keep ids and hex values in step with the server copy (`apps/server/src/lib/profile-appearance.ts`). */
export const PROFILE_ACCENT_PRESETS = {
	coral: { label: "Coral", hex: "#d9533f" },
	amber: { label: "Amber", hex: "#c98a1b" },
	moss: { label: "Moss", hex: "#7a9a3a" },
	jade: { label: "Jade", hex: "#2f9e77" },
	lagoon: { label: "Lagoon", hex: "#2596ad" },
	cobalt: { label: "Cobalt", hex: "#4a72d8" },
	violet: { label: "Violet", hex: "#8a5fd6" },
	rose: { label: "Rose", hex: "#cf4f86" },
	slate: { label: "Slate", hex: "#8b9aab" },
} as const;

export type ProfileAccentId = keyof typeof PROFILE_ACCENT_PRESETS;

export const PROFILE_BANNER_FRAMES = {
	none: { label: "None", description: "Standard banner crop" },
	cinema: { label: "Cinema", description: "Inset frame on your banner" },
	editorial: {
		label: "Editorial",
		description: "Soft depth on the hero strip",
	},
} as const;

export type ProfileBannerFrameId = keyof typeof PROFILE_BANNER_FRAMES;

export function isProfileAccentId(value: unknown): value is ProfileAccentId {
	return typeof value === "string" && value in PROFILE_ACCENT_PRESETS;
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
	return typeof value === "string" && value in PROFILE_BANNER_FRAMES;
}

export function readProfileAccentPref(
	preferences: Record<string, unknown> | null | undefined,
): ProfileAccent | null {
	if (preferences == null) return null;
	const raw = preferences[PROFILE_PREF_PROFILE_ACCENT];
	return isProfileAccent(raw) ? raw : null;
}

export function readProfileBannerFramePref(
	preferences: Record<string, unknown> | null | undefined,
): ProfileBannerFrameId {
	if (preferences == null) return "none";
	const raw = preferences[PROFILE_PREF_BANNER_FRAME];
	return isProfileBannerFrameId(raw) ? raw : "none";
}

export function profileAccentHex(accent: ProfileAccent): string {
	return isCustomProfileAccent(accent)
		? accent
		: PROFILE_ACCENT_PRESETS[accent].hex;
}

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** The accent a patron has set, ready for CSS; null when unset or not a hex color. */
export function resolveProfileAccentColor(
	accentColor: string | null | undefined,
): string | null {
	const value = accentColor?.trim() ?? "";
	return HEX_COLOR.test(value) ? value : null;
}

/** When legacy profiles only stored `accentColor`, map hex back to a preset, or keep it as a custom color. */
export function inferProfileAccentFromHex(
	hex: string | null | undefined,
): ProfileAccent | null {
	const normalized = hex?.trim().toLowerCase();
	if (!normalized) return null;
	for (const [id, def] of Object.entries(PROFILE_ACCENT_PRESETS) as [
		ProfileAccentId,
		(typeof PROFILE_ACCENT_PRESETS)[ProfileAccentId],
	][]) {
		if (def.hex.toLowerCase() === normalized) return id;
	}
	return isCustomProfileAccent(normalized) ? normalized : null;
}

/** Public profile hero — banner frame styling without extra borders on the page shell. */
export function profileBannerFrameClass(
	frame: ProfileBannerFrameId,
): string | undefined {
	switch (frame) {
		case "cinema":
			return "shadow-[inset_0_0_0_3px_rgba(255,255,255,0.22)]";
		case "editorial":
			return "shadow-[inset_0_0_0_2px_rgba(255,255,255,0.16),0_32px_64px_-28px_rgba(0,0,0,0.65)]";
		default:
			return undefined;
	}
}
