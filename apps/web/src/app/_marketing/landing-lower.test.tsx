import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import {
	LANDING_CLOSING,
	LANDING_FAQ,
	LANDING_LOOK_AROUND,
} from "./landing-content";
import { LandingClosing, LandingFaq } from "./landing-lower";

function visibleText(html: string): string {
	return html
		.replace(/<[^>]+>/g, " ")
		.replaceAll("&#x27;", "'")
		.replaceAll("&amp;", "&");
}

describe("the end of the page", () => {
	test("ships every question and answer in the HTML", () => {
		const html = renderToStaticMarkup(<LandingFaq />);
		const text = visibleText(html);
		expect(html.match(/<details/g)?.length).toBe(LANDING_FAQ.items.length);
		for (const item of LANDING_FAQ.items) {
			expect(text).toContain(item.question);
			expect(text).toContain(item.answer);
		}
	});

	test("the closing offers sign-up and a look around, and no form", () => {
		const html = renderToStaticMarkup(<LandingClosing />);
		for (const line of LANDING_CLOSING.headingLines) {
			expect(html).toContain(line);
		}
		expect(html.match(/href="\/sign-up"/g)).toHaveLength(1);
		expect(html).toContain(`href="${LANDING_LOOK_AROUND.href}"`);
		expect(html).not.toContain("<form");
	});
});
