import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { LANDING_HERO, LANDING_TOP_CARDS } from "./landing-content";
import { LandingTopRow } from "./landing-top-row";

describe("LandingTopRow", () => {
	const html = renderToStaticMarkup(<LandingTopRow />);

	test("ships every card, with only the centred one as a link", () => {
		for (const card of LANDING_TOP_CARDS.items) {
			expect(html).toContain(
				`aria-label="${card.title.replaceAll("'", "&#x27;")}"`,
			);
		}
		expect(html.match(/<a /g)).toHaveLength(1);
		expect(html).toContain('href="/movies/129"');
	});

	test("repeats the cards on both sides, hidden from screen readers", () => {
		const count = LANDING_TOP_CARDS.items.length;
		expect(html.match(/data-suggestion-slot/g)).toHaveLength(count * 3);
		expect(
			html.match(/data-suggestion-slot="" aria-hidden="true"/g),
		).toHaveLength(count * 2);
	});

	test("side cards name what they bring in", () => {
		expect(html).toContain('aria-label="Show Severance"');
		expect(html).toContain('aria-label="Show Elden Ring"');
	});

	test("the line under the headline says what Sense is for", () => {
		expect(LANDING_HERO.subline).toContain("movies, shows, anime and games");
	});
});
