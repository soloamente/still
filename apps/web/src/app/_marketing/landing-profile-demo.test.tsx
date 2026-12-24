import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { LANDING_PROFILE } from "./landing-content";
import { LandingProfileDemo } from "./landing-profile-demo";

describe("LandingProfileDemo", () => {
	const html = renderToStaticMarkup(<LandingProfileDemo />);

	test("renders every interest tab, Movies selected first", () => {
		for (const tab of LANDING_PROFILE.tabs) expect(html).toContain(tab.label);
		expect(html).toMatch(/aria-pressed="true"[^>]*data-segment-id="movies"/);
	});

	test("shows the Movies shelf by default, titles as poster alt text", () => {
		for (const item of LANDING_PROFILE.shelves.movies) {
			expect(html).toContain(`alt="${item.title}"`);
		}
	});

	test("names the person and their counts", () => {
		expect(html).toContain(LANDING_PROFILE.person.name);
		for (const stat of LANDING_PROFILE.person.stats) {
			expect(html).toContain(stat.label);
		}
	});
});
