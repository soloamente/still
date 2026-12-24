import { heroCountryName } from "@/lib/listing-detail-hero-facts";
import type { ArtistEvent } from "./music-types";

export const ALL_COUNTRIES = "ALL";

type Placed = Pick<ArtistEvent, "countryCode">;

/** The viewer's own country when there is a date in it, else all of them. */
export function startCountry(
	events: readonly Placed[],
	region: string | null,
): string {
	return region && events.some(({ countryCode }) => countryCode === region)
		? region
		: ALL_COUNTRIES;
}

/** The viewer's country first, dates or not, then the others by name. */
export function eventCountries(
	events: readonly Placed[],
	region: string | null,
): string[] {
	const codes = new Set(
		events.flatMap(({ countryCode }) => (countryCode ? [countryCode] : [])),
	);
	const others = [...codes]
		.filter((code) => code !== region)
		.sort((a, b) =>
			(heroCountryName(a) ?? a).localeCompare(heroCountryName(b) ?? b),
		);
	return region ? [region, ...others] : others;
}

/** "2027-07-07" in parts, without the reader's time zone moving the day. */
export function eventDay(date: string): {
	month: string;
	day: string;
	year: string;
} {
	const [year = "", month = "", day = ""] = date.split("-");
	return {
		month: new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
			month: "short",
			timeZone: "UTC",
		}),
		day: String(Number(day)),
		year: month ? year : "",
	};
}
