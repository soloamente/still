import { CATALOG_WATCH_REGION_OPTIONS } from "./catalog-watch-region-options";
import { HANDLE_RE } from "./onboarding-handle";

const HANDLE_MAX = 24;

/**
 * The name to start from. Email sign-ups get a stand-in made from the address;
 * prefilling it would publish part of that address.
 */
export function onboardingNamePrefill(input: {
	profileName: string | null | undefined;
	accountName: string | null | undefined;
	email: string | null | undefined;
}): string {
	const saved = input.profileName?.trim();
	if (saved) return saved;
	const name = input.accountName?.trim() ?? "";
	const local = (input.email ?? "").split("@")[0] ?? "";
	const plain = (value: string) =>
		value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
	return plain(name) === plain(local) ? "" : name;
}

function handleSlug(name: string, separator: string): string {
	return name
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.split(/[^a-z0-9]+/)
		.filter(Boolean)
		.join(separator)
		.slice(0, HANDLE_MAX)
		.replace(/[._-]+$/, "");
}

/** Handles to try for a name, nicest first. */
export function onboardingHandleIdeas(name: string): string[] {
	const joined = handleSlug(name, "");
	const parts = handleSlug(name, " ").split(" ");
	const first = parts[0] ?? "";
	const last = parts.length > 1 ? (parts.at(-1) ?? "") : "";
	const ideas = [
		first,
		joined,
		handleSlug(name, "."),
		last ? `${first}${last[0]}` : "",
		first ? `its${first}` : "",
		first ? `${first}.watches` : "",
	];
	return [...new Set(ideas)].filter((idea) => HANDLE_RE.test(idea));
}

const REGION_BY_TIME_ZONE: Record<string, string> = {
	"Europe/London": "GB",
	"Europe/Berlin": "DE",
	"Europe/Paris": "FR",
	"Europe/Rome": "IT",
	"Europe/Madrid": "ES",
	"Europe/Amsterdam": "NL",
	"Asia/Tokyo": "JP",
	"Asia/Seoul": "KR",
	"America/Sao_Paulo": "BR",
	"America/Mexico_City": "MX",
	"Asia/Kolkata": "IN",
	"Asia/Calcutta": "IN",
	"Europe/Stockholm": "SE",
	"Europe/Oslo": "NO",
	"Europe/Copenhagen": "DK",
	"Europe/Helsinki": "FI",
	"Europe/Dublin": "IE",
	"Pacific/Auckland": "NZ",
	"Europe/Warsaw": "PL",
	"Europe/Lisbon": "PT",
	"Europe/Vienna": "AT",
	"Europe/Zurich": "CH",
	"Europe/Brussels": "BE",
	"America/Toronto": "CA",
	"America/Vancouver": "CA",
	"America/New_York": "US",
	"America/Chicago": "US",
	"America/Denver": "US",
	"America/Los_Angeles": "US",
};

/** Country to preselect: the clock first, since many browsers say en-US anywhere. */
export function guessOnboardingRegion(
	timeZone: string | undefined,
	languages: readonly string[],
): string | null {
	if (timeZone?.startsWith("Australia/")) return "AU";
	const byClock = timeZone ? REGION_BY_TIME_ZONE[timeZone] : undefined;
	if (byClock) return byClock;
	const known = new Set(CATALOG_WATCH_REGION_OPTIONS.map((o) => o.value));
	for (const language of languages) {
		const region = language.split("-").at(-1)?.toUpperCase() ?? "";
		if (language.includes("-") && known.has(region)) return region;
	}
	return null;
}
