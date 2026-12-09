/**
 * Rough sign-in location for Settings → Security device cards, read from the
 * geo headers our hosts already send (Cloudflare first, then Vercel). No
 * third-party lookup. `null` when nothing usable is present (localhost).
 */
export type SessionGeo = { city: string | null; country: string | null };

/** "Unknown" and Tor codes the hosts send when they can't place an IP. */
const UNKNOWN_COUNTRY_CODES = new Set(["XX", "T1"]);

const GEO_HEADER_SOURCES: readonly [city: string, country: string][] = [
	["cf-ipcity", "cf-ipcountry"],
	["x-vercel-ip-city", "x-vercel-ip-country"],
];

function decodeHeaderValue(value: string): string {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}

function cleanCity(value: string | null): string | null {
	if (!value) return null;
	const decoded = decodeHeaderValue(value).trim();
	return decoded.length > 0 ? decoded : null;
}

function cleanCountry(value: string | null): string | null {
	const code = value?.trim().toUpperCase() ?? "";
	if (!/^[A-Z]{2}$/.test(code) || UNKNOWN_COUNTRY_CODES.has(code)) return null;
	return code;
}

export function sessionGeoFromHeaders(
	headers: Headers | undefined | null,
): SessionGeo | null {
	if (!headers) return null;
	for (const [cityHeader, countryHeader] of GEO_HEADER_SOURCES) {
		const city = cleanCity(headers.get(cityHeader));
		const country = cleanCountry(headers.get(countryHeader));
		if (city || country) return { city, country };
	}
	return null;
}
