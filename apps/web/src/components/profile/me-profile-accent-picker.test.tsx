import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { PROFILE_ACCENT_PRESETS } from "@/lib/profile-appearance";
import { MeProfileAccentPicker } from "./me-profile-accent-picker";

function render(props: Partial<Parameters<typeof MeProfileAccentPicker>[0]>) {
	return renderToStaticMarkup(
		<MeProfileAccentPicker
			value={null}
			onChange={() => {}}
			locked={false}
			{...props}
		/>,
	);
}

describe("MeProfileAccentPicker", () => {
	test("offers every accent plus None", () => {
		const html = render({});
		for (const { label } of Object.values(PROFILE_ACCENT_PRESETS)) {
			expect(html).toContain(label);
		}
		expect(html).toContain("None");
		expect(html).not.toContain("/pricing#immersed");
	});

	test("links to the plan when locked", () => {
		expect(render({ locked: true })).toContain("/pricing#immersed");
	});

	test("shows the color mixer only for a custom color", () => {
		expect(render({ value: "jade" })).not.toContain("Hex code");
		expect(render({ value: "#123abc" })).toContain("Hex code");
		expect(render({ value: "#123abc", locked: true })).not.toContain(
			"Hex code",
		);
	});
});
