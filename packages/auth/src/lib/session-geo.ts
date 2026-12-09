/**
 * Rough sign-in location for Settings → Security device cards, read from the
 * geo headers our hosts already send (Vercel first, then Cloudflare). No
 * third-party lookup. `null` when nothing usable is present (localhost).
 * Vercel is read first because it overwrites its own headers at the edge, so a
 * client cannot fake them; a client-sent `cf-*` header must not beat them.
 */
export type SessionGeo = { city: string | null; country: string | null };

/** "Unknown" and Tor codes the hosts send when they can't place an IP. */
const UNKNOWN_COUNTRY_CODES = new Set(["XX", "T1"]);

/** The city is stored on the session row and shown to the user. */
const MAX_CITY_LENGTH = 80;

const GEO_HEADER_SOURCES: readonly [city: string, country: string][] = [
	["x-vercel-ip-city", "x-vercel-ip-country"],
	["cf-ipcity", "cf-ipcountry"],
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
	const cleaned = decodeHeaderValue(value)
		.replace(/[\p{Cc}\p{Cf}]/gu, "")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, MAX_CITY_LENGTH)
		.trim();
	return cleaned.length > 0 ? cleaned : null;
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
