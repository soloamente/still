/**
 * Short text bits for the detail hero: the kind · genres line under the title
 * and the facts line under the synopsis (date · runtime · rating · country ·
 * status). Pure helpers so film, TV and game pages share the wording.
 */

const HERO_DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
	month: "long",
	day: "numeric",
	year: "numeric",
	timeZone: "UTC",
});

let regionNames: Intl.DisplayNames | null | undefined;

/** "Movie · Adventure · Drama" — the kind, then at most two genres. */
export function buildHeroKindBits(
	kind: string,
	genres: readonly (string | null | undefined)[] | null | undefined,
	maxGenres = 2,
): string[] {
	const bits = [kind];
	for (const genre of genres ?? []) {
		if (bits.length > maxGenres) break;
		const name = genre?.trim();
		if (name && !bits.includes(name)) bits.push(name);
	}
	return bits;
}

/** "July 15, 2026" from an ISO date (or date-time), else null. */
export function formatHeroDate(value: unknown): string | null {
	if (value == null) return null;
	const raw =
		value instanceof Date ? value.toISOString() : String(value).trim();
	if (!raw) return null;
	const day = /^\d{4}-\d{2}-\d{2}/.exec(raw)?.[0];
	if (!day) return null;
	const date = new Date(`${day}T00:00:00Z`);
	if (Number.isNaN(date.getTime())) return null;
	return HERO_DATE_FORMAT.format(date);
}

/** "2 hours, 53 minutes" — the long form the hero facts line uses. */
export function formatHeroRuntime(
	minutes: number | null | undefined,
): string | null {
	if (minutes == null || !Number.isFinite(minutes) || minutes <= 0) return null;
	const total = Math.round(minutes);
	const h = Math.floor(total / 60);
	const m = total % 60;
	const parts: string[] = [];
	if (h > 0) parts.push(`${h} ${h === 1 ? "hour" : "hours"}`);
	if (m > 0) parts.push(`${m} ${m === 1 ? "minute" : "minutes"}`);
	return parts.join(", ");
}

/** Country name for an ISO 3166-1 code ("GB" → "United Kingdom"). */
export function heroCountryName(iso: string | null | undefined): string | null {
	const code = iso?.trim().toUpperCase();
	if (!code || !/^[A-Z]{2}$/.test(code)) return null;
	if (regionNames === undefined) {
		try {
			regionNames = new Intl.DisplayNames(["en"], { type: "region" });
		} catch {
			regionNames = null;
		}
	}
	return regionNames?.of(code) ?? code;
}

type ReleaseDatesShape =
	| {
			results?: {
				iso_3166_1: string;
				release_dates?: { certification?: string | null }[];
			}[];
	  }
	| null
	| undefined;

/**
 * Film certification (e.g. "R", "PG-13") for the viewer's region, falling
 * back to the US, then to the first region that has one.
 */
export function movieHeroCertification(
	releaseDates: ReleaseDatesShape,
	region: string | null | undefined,
): string | null {
	const results = releaseDates?.results ?? [];
	const certFor = (iso: string | null | undefined) => {
		if (!iso) return null;
		const block = results.find((r) => r.iso_3166_1 === iso.toUpperCase());
		for (const rd of block?.release_dates ?? []) {
			const cert = rd.certification?.trim();
			if (cert) return cert;
		}
		return null;
	};
	const direct = certFor(region) ?? certFor("US");
	if (direct) return direct;
	for (const block of results) {
		const cert = certFor(block.iso_3166_1);
		if (cert) return cert;
	}
	return null;
}

/** Drops empty bits and duplicates, keeping order. */
export function compactHeroBits(
	bits: readonly (string | null | undefined | false)[],
): string[] {
	const out: string[] = [];
	for (const bit of bits) {
		const text = typeof bit === "string" ? bit.trim() : "";
		if (text && !out.includes(text)) out.push(text);
	}
	return out;
}

/**
 * TV content rating (e.g. "TV-MA") for the viewer's region, falling back to
 * the US, then to the first region that has one.
 */
export function tvHeroContentRating(
	contentRatings:
		| { results?: { iso_3166_1: string; rating?: string | null }[] }
		| null
		| undefined,
	region: string | null | undefined,
): string | null {
	const results = contentRatings?.results ?? [];
	const ratingFor = (iso: string | null | undefined) => {
		if (!iso) return null;
		const row = results.find((r) => r.iso_3166_1 === iso.toUpperCase());
		return row?.rating?.trim() || null;
	};
	return (
		ratingFor(region) ??
		ratingFor("US") ??
		results.map((r) => r.rating?.trim()).find(Boolean) ??
		null
	);
}
