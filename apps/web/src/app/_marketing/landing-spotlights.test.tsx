import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { LANDING_LOG, LANDING_TASTE } from "./landing-content";
import { LandingLogTry } from "./landing-log-try";
import { LandingTaste } from "./landing-spotlights";

describe("LandingLogTry", () => {
	const html = renderToStaticMarkup(<LandingLogTry />);

	test("offers every interest and opens on the movie", () => {
		for (const example of LANDING_LOG.examples) {
			expect(html).toContain(`data-segment-id="${example.id}"`);
		}
		expect(html).toContain("Try logging Dune: Part Two");
		expect(html).toContain("In theaters");
	});

	test("saving goes to sign-up, since nothing is stored", () => {
		expect(html).toContain('href="/sign-up"');
	});
});

describe("LandingTaste", () => {
	const html = renderToStaticMarkup(<LandingTaste />);

	test("shows the match and every shared title", () => {
		expect(html).toContain("82%");
		for (const item of LANDING_TASTE.shared) {
			expect(html).toContain(`alt="${item.title}"`);
		}
	});
});
