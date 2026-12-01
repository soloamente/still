/**
 * Server-side theme registry — ids and Immersed tier only (no web imports).
 */

export const APP_THEME_IDS = [
	"theme-theater",

	"theme-lobby-light",

	"theme-noir",

	"theme-ember",

	"theme-midnight",

	"theme-adaptive",
] as const;

export type AppThemeId = (typeof APP_THEME_IDS)[number];

export type AppThemeTier = "free" | "pro";

const THEME_TIERS: Record<AppThemeId, AppThemeTier> = {
	"theme-theater": "free",

	"theme-lobby-light": "free",

	"theme-noir": "free",

	"theme-ember": "pro",

	"theme-midnight": "pro",

	"theme-adaptive": "free",
};

export function isAppThemeId(value: unknown): value is AppThemeId {
	return (
		typeof value === "string" &&
		(APP_THEME_IDS as readonly string[]).includes(value)
	);
}

export function appThemeTier(themeId: AppThemeId): AppThemeTier {
	return THEME_TIERS[themeId];
}
