import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { COMPANION_CHROME_STORE_URL } from "@/lib/companion-store-urls";

import { LANDING_BENTO } from "./landing-content";

// The list card's portrait helpers read the public env.
process.env.NEXT_PUBLIC_SERVER_URL ??= "http://localhost:3000";
const { LandingBento } = await import("./landing-bento");
const { LandingExtension } = await import("./landing-extension");

describe("LandingExtension", () => {
	const html = renderToStaticMarkup(<LandingExtension />);

	test("links to the store and to the extension's own page", () => {
		expect(html).toContain(COMPANION_CHROME_STORE_URL);
		expect(html).toContain('href="/companion"');
	});
});

describe("LandingBento", () => {
	const html = renderToStaticMarkup(<LandingBento />);

	test("renders every tile", () => {
		const text = html.replaceAll("&amp;", "&").replaceAll("&#x27;", "'");
		for (const tile of LANDING_BENTO.tiles) {
			expect(text).toContain(tile.label);
			expect(text).toContain(tile.body);
		}
	});
});
