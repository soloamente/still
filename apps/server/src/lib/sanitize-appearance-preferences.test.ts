import { describe, expect, test } from "bun:test";

import { PROFILE_ACCENT_IDS, profileAccentHex } from "./profile-appearance";
import { sanitizeAppearancePreferences } from "./sanitize-appearance-preferences";

describe("sanitizeAppearancePreferences — profile accent", () => {
	test("keeps an accent from the set on a plan that includes it", () => {
		expect(
			sanitizeAppearancePreferences({ profileAccent: "jade" }, true),
		).toEqual({ ok: true, preferences: { profileAccent: "jade" } });
	});

	test("keeps a custom #rrggbb color and rejects anything else", () => {
		expect(
			sanitizeAppearancePreferences({ profileAccent: "#123abc" }, true),
		).toMatchObject({ ok: true });
		expect(profileAccentHex("#123abc")).toBe("#123abc");
		for (const profileAccent of ["#12", "#123abc80", "red", "#12345g", 5]) {
			expect(
				sanitizeAppearancePreferences({ profileAccent }, true),
			).toMatchObject({ ok: false, status: 400 });
		}
	});

	test("null removes the accent, on any plan", () => {
		for (const isPro of [true, false]) {
			expect(
				sanitizeAppearancePreferences(
					{ profileAccent: null, smoothScroll: true },
					isPro,
				),
			).toEqual({ ok: true, preferences: { smoothScroll: true } });
		}
	});

	test("a retired orange counts as no accent instead of blocking the save", () => {
		expect(
			sanitizeAppearancePreferences({ profileAccent: "desert" }, true),
		).toEqual({ ok: true, preferences: {} });
	});

	test("rejects unknown accents and plans without accents", () => {
		expect(
			sanitizeAppearancePreferences({ profileAccent: "nope" }, true),
		).toMatchObject({ ok: false, status: 400 });
		expect(
			sanitizeAppearancePreferences({ profileAccent: "jade" }, false),
		).toMatchObject({ ok: false, status: 403 });
	});

	test("server and web offer the same accents", async () => {
		// Runtime path: the web app is outside this package's TypeScript project.
		const webModule = new URL(
			"../../../web/src/lib/profile-appearance.ts",
			import.meta.url,
		).href;
		const { PROFILE_ACCENT_PRESETS } = (await import(webModule)) as {
			PROFILE_ACCENT_PRESETS: Record<string, { hex: string }>;
		};
		expect(
			Object.fromEntries(
				PROFILE_ACCENT_IDS.map((id) => [id, profileAccentHex(id)]),
			),
		).toEqual(
			Object.fromEntries(
				Object.entries(PROFILE_ACCENT_PRESETS).map(([id, { hex }]) => [
					id,
					hex,
				]),
			),
		);
	});
});
