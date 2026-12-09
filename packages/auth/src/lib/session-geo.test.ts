import { describe, expect, test } from "bun:test";
import { sessionGeoFromHeaders } from "./session-geo";

const h = (entries: Record<string, string>) => new Headers(entries);

describe("sessionGeoFromHeaders", () => {
	test("reads Cloudflare city and country", () => {
		expect(
			sessionGeoFromHeaders(h({ "cf-ipcity": "Milan", "cf-ipcountry": "IT" })),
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

	test("prefers Cloudflare when both are present", () => {
		expect(
			sessionGeoFromHeaders(
				h({ "cf-ipcountry": "IT", "x-vercel-ip-country": "FR" }),
			),
		).toEqual({ city: null, country: "IT" });
	});

	test("drops unknown country codes and empty values", () => {
		expect(sessionGeoFromHeaders(h({ "cf-ipcountry": "XX" }))).toBeNull();
		expect(sessionGeoFromHeaders(h({ "cf-ipcountry": "T1" }))).toBeNull();
		expect(sessionGeoFromHeaders(h({ "cf-ipcity": "  " }))).toBeNull();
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
