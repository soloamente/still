import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import {
	COMPANION_DISCORD_HELPER,
	COMPANION_FAQ_ITEMS,
	COMPANION_SERVICES,
} from "@/lib/companion-page-copy";
import { COMPANION_CHROME_STORE_URL } from "@/lib/companion-store-urls";

import { CompanionPage } from "./companion-page";

describe("the extension page", () => {
	const html = renderToStaticMarkup(<CompanionPage />);

	test("has one main heading and keeps the anchors other pages link to", () => {
		expect(html.match(/<h1/g)).toHaveLength(1);
		expect(html).toContain('id="install"');
		expect(html).toContain(`id="${COMPANION_DISCORD_HELPER.anchorId}"`);
	});

	test("the main button opens the live store listing", () => {
		expect(html).toContain(COMPANION_CHROME_STORE_URL);
		expect(html).toContain("Add to Chrome");
		expect(html).not.toContain("Coming soon");
	});

	test("starts the example before the episode is logged", () => {
		expect(html).toContain("Watching with Sense");
		expect(html).not.toContain("Logged S2 E9");
	});

	test("names every service and ships every answer", () => {
		for (const { service } of COMPANION_SERVICES) {
			expect(html).toContain(`alt="${service}"`);
		}
		expect(html.match(/<details/g)).toHaveLength(COMPANION_FAQ_ITEMS.length);
	});
});
