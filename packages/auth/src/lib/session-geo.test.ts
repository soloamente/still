import { describe, expect, test } from "bun:test";
import { sessionGeoFromHeaders } from "./session-geo";

const h = (entries: Record<string, string>) => new Headers(entries);

describe("sessionGeoFromHeaders", () => {
	test("reads Vercel city and country", () => {
		expect(
			sessionGeoFromHeaders(
				h({ "x-vercel-ip-city": "Milan", "x-vercel-ip-country": "IT" }),
			),
		).toEqual({ city: "Milan", country: "IT" });
	});

	test("decodes Vercel's URL-encoded city", () => {
		expect(
			sessionGeoFromHeaders(
				h({
					"x-vercel-ip-city": "S%C3%A3o%20Paulo",
					"x-vercel-ip-country": "BR",
				}),
			),
		).toEqual({ city: "São Paulo", country: "BR" });
	});

	test("prefers Vercel over Cloudflare when both are present", () => {
		expect(
			sessionGeoFromHeaders(
				h({
					"x-vercel-ip-city": "Milan",
					"x-vercel-ip-country": "IT",
					"cf-ipcity": "Paris",
					"cf-ipcountry": "FR",
				}),
			),
		).toEqual({ city: "Milan", country: "IT" });
	});

	test("falls back to Cloudflare when no Vercel headers are present", () => {
		expect(
			sessionGeoFromHeaders(h({ "cf-ipcity": "Milan", "cf-ipcountry": "IT" })),
		).toEqual({ city: "Milan", country: "IT" });
	});

	test("falls through to Cloudflare when Vercel country is unknown", () => {
		expect(
			sessionGeoFromHeaders(
				h({
					"x-vercel-ip-country": "XX",
					"cf-ipcity": "Milan",
					"cf-ipcountry": "IT",
				}),
			),
		).toEqual({ city: "Milan", country: "IT" });
	});

	test("drops the XX country code", () => {
		expect(sessionGeoFromHeaders(h({ "cf-ipcountry": "XX" }))).toBeNull();
	});

	test("drops the T1 country code", () => {
		expect(sessionGeoFromHeaders(h({ "cf-ipcountry": "T1" }))).toBeNull();
	});

	test("drops a blank city", () => {
		expect(sessionGeoFromHeaders(h({ "cf-ipcity": "  " }))).toBeNull();
	});

	test("uppercases a lowercase country", () => {
		expect(sessionGeoFromHeaders(h({ "cf-ipcountry": "it" }))).toEqual({
			city: null,
			country: "IT",
		});
	});

	test("rejects malformed country codes", () => {
		expect(sessionGeoFromHeaders(h({ "cf-ipcountry": "USA" }))).toBeNull();
		expect(sessionGeoFromHeaders(h({ "cf-ipcountry": "1A" }))).toBeNull();
	});

	test("trims whitespace around the city", () => {
		expect(
			sessionGeoFromHeaders(
				h({ "cf-ipcity": "  Milan  ", "cf-ipcountry": "IT" }),
			),
		).toEqual({ city: "Milan", country: "IT" });
	});

	test("collapses inner whitespace runs in the city", () => {
		expect(sessionGeoFromHeaders(h({ "cf-ipcity": "New   York" }))?.city).toBe(
			"New York",
		);
	});

	test("returns a city with no country", () => {
		expect(sessionGeoFromHeaders(h({ "cf-ipcity": "Milan" }))).toEqual({
			city: "Milan",
			country: null,
		});
	});

	test("strips control and zero-width characters from the city", () => {
		expect(
			sessionGeoFromHeaders(
				h({
					"x-vercel-ip-city": "Mi%00la%E2%80%8Bn",
					"x-vercel-ip-country": "IT",
				}),
			),
		).toEqual({ city: "Milan", country: "IT" });
	});

	test("drops a city made only of control characters", () => {
		expect(
			sessionGeoFromHeaders(h({ "x-vercel-ip-city": "%00%E2%80%8B" })),
		).toBeNull();
	});

	test("caps a long city at 80 characters", () => {
		const city = sessionGeoFromHeaders(
			h({ "cf-ipcity": "a".repeat(200) }),
		)?.city;
		expect(city).toBe("a".repeat(80));
	});

	test("returns null with no headers", () => {
		expect(sessionGeoFromHeaders(undefined)).toBeNull();
		expect(sessionGeoFromHeaders(h({}))).toBeNull();
	});

	test("keeps malformed percent-encoding as-is instead of throwing", () => {
		expect(
			sessionGeoFromHeaders(h({ "x-vercel-ip-city": "Bad%E0" }))?.city,
		).toBe("Bad%E0");
	});
});
