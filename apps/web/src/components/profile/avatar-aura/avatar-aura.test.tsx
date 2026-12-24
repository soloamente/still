import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { AvatarAura } from "./avatar-aura";

const photo = <i data-photo />;

describe("AvatarAura", () => {
	test("leaves the portrait alone on the free plan", () => {
		expect(
			renderToStaticMarkup(<AvatarAura planTier="still">{photo}</AvatarAura>),
		).toBe('<i data-photo="true"></i>');
	});

	test("draws one ring in the plan's color around the portrait", () => {
		for (const tier of ["attuned", "immersed", "devoted"] as const) {
			const html = renderToStaticMarkup(
				<AvatarAura planTier={tier}>{photo}</AvatarAura>,
			);
			expect(html.match(/avatar-aura-ring--/g)).toHaveLength(1);
			expect(html).toContain(`avatar-aura-ring--${tier}`);
			expect(html).toContain("data-photo");
		}
	});

	test("shows the staff ring over a paid plan", () => {
		const html = renderToStaticMarkup(
			<AvatarAura planTier="devoted" staffRole="admin">
				{photo}
			</AvatarAura>,
		);
		expect(html).toContain("avatar-aura-ring--staff");
		expect(html).not.toContain("avatar-aura-ring--devoted");
	});

	test("keeps the photo at its full size, with the ring outside it", () => {
		const html = renderToStaticMarkup(
			<AvatarAura planTier="attuned">{photo}</AvatarAura>,
		);
		expect(html).not.toContain("margin");
		expect(html).toContain("size-full");
	});
});
