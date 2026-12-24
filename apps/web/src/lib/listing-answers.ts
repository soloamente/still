/**
 * The quick answers on film and show pages (where to watch, how long, is there
 * a scene after the credits) and the rows of the Details card. Pure helpers over
 * the TMDb payload: a fact TMDb does not have is left out, never guessed.
 */
import { isoDateText } from "@/lib/iso-date-text";
import {
	formatHeroDate,
	heroCountryName,
} from "@/lib/listing-detail-hero-facts";
import type {
	TmdbWatchProviderRow,
	TmdbWatchProvidersByCountry,
} from "@/lib/movie-watch-providers";

export type FactRow = { label: string; value: string };

export type WatchAnswer = {
	/** "Stream on Netflix and 1 more" */
	label: string;
	/** Named beside the answer, because it is only true there. */
	country: string | null;
	logos: { id: number; path: string }[];
};

export type ListingFactsJson = {
	budget?: number | null;
	revenue?: number | null;
	status?: string | null;
	homepage?: string | null;
	imdb_id?: string | null;
	external_ids?: { imdb_id?: string | null } | null;
	keywords?: {
		keywords?: { name: string }[];
		results?: { name: string }[];
	} | null;
	release_dates?: {
		results?: {
			iso_3166_1: string;
			release_dates?: { type?: number; release_date?: string | Date }[];
		}[];
	} | null;
	spoken_languages?: { english_name?: string; name?: string }[] | null;
	production_countries?: { iso_3166_1: string }[] | null;
	created_by?: { id: number; name: string }[] | null;
	next_episode_to_air?: NextEpisode | null;
};

export type NextEpisode = {
	season_number: number;
	episode_number: number;
	air_date?: string | Date | null;
};

const LOGOS_SHOWN = 3;
const THEMES_SHOWN = 8;
/** TMDb is volunteer-edited; a "$12" budget is a placeholder. */
const MIN_CREDIBLE_MONEY = 10_000;
const AFTER_CREDITS = "aftercreditsstinger";
const DURING_CREDITS = "duringcreditsstinger";
/** TMDb release types. */
const THEATRICAL_LIMITED = 2;
const THEATRICAL = 3;
const DIGITAL = 4;
const PHYSICAL = 5;

/** "the United States", but plain "Portugal". */
function countryInSentence(region: string): string {
	const name = heroCountryName(region) ?? region;
	return /^(United |Netherlands|Philippines|Bahamas|Maldives)|Republic$|Islands$/.test(
		name,
	)
		? `the ${name}`
		: name;
}

/** Ad tiers and channels sold inside another service repeat the main service. */
function isServiceVariant(name: string): boolean {
	return /\bwith ads\b|\bchannel\b/i.test(name);
}

function rankedServices(
	rows: readonly TmdbWatchProviderRow[] | undefined,
): TmdbWatchProviderRow[] {
	const sorted = (rows ?? []).toSorted(
		(a, b) => (a.display_priority ?? 999) - (b.display_priority ?? 999),
	);
	const main = sorted.filter((row) => !isServiceVariant(row.provider_name));
	return main.length > 0 ? main : sorted;
}

export function resolveWatchAnswer(
	providers: TmdbWatchProvidersByCountry | null | undefined,
	region: string | null,
): WatchAnswer | null {
	if (!providers || Object.keys(providers).length === 0) return null;
	if (!region) return { label: "See where to watch", country: null, logos: [] };

	const country = countryInSentence(region);
	const local = providers[region];
	const ways = [
		{ verb: "Stream", rows: rankedServices(local?.flatrate) },
		{ verb: "Rent", rows: rankedServices(local?.rent) },
		{ verb: "Buy", rows: rankedServices(local?.buy) },
	];
	const way = ways.find((w) => w.rows.length > 0);
	const lead = way?.rows[0];
	if (!way || !lead) {
		return {
			label: `Not at home in ${country} yet`,
			country: null,
			logos: [],
		};
	}
	const others = way.rows.length - 1;
	return {
		label: `${way.verb} on ${lead.provider_name}${others > 0 ? ` and ${others} more` : ""}`,
		country,
		logos: way.rows
			.filter((row) => row.logo_path)
			.slice(0, LOGOS_SHOWN)
			.map((row) => ({ id: row.provider_id, path: row.logo_path })),
	};
}

function toRegion(value: string | null | undefined): string | null {
	const code = value?.trim().toUpperCase() ?? "";
	return /^[A-Z]{2}$/.test(code) && code !== "XX" ? code : null;
}

/** The saved country, else the connection's, else the browser language's. */
export function resolveViewerRegion(
	saved: string | null,
	headers: Pick<Headers, "get">,
): { region: string | null; isGuess: boolean } {
	const chosen = toRegion(saved);
	if (chosen) return { region: chosen, isGuess: false };
	const connection =
		toRegion(headers.get("x-vercel-ip-country")) ??
		toRegion(headers.get("cf-ipcountry"));
	const language = /^[a-z]{2,3}-([a-z]{2})\b/i.exec(
		headers.get("accept-language")?.trim() ?? "",
	)?.[1];
	return { region: connection ?? toRegion(language), isGuess: true };
}

export function listingKeywordNames(json: ListingFactsJson | null): string[] {
	const list = json?.keywords?.keywords ?? json?.keywords?.results ?? [];
	return list.map((k) => k.name);
}

/** Only ever says yes: a missing tag does not mean there is no scene. */
export function creditsSceneNote(keywords: readonly string[]): string | null {
	const during = keywords.includes(DURING_CREDITS);
	const after = keywords.includes(AFTER_CREDITS);
	if (during && after) return "There are scenes during and after the credits";
	if (after) return "There's a scene after the credits";
	if (during) return "There's a scene during the credits";
	return null;
}

/** Clock time a film ends if it starts at `now`. */
export function finishTimeLabel(
	now: Date,
	runtimeMinutes: number | null,
	locale?: string,
): string | null {
	if (!runtimeMinutes || runtimeMinutes <= 0) return null;
	const end = new Date(now.getTime() + runtimeMinutes * 60_000);
	return new Intl.DateTimeFormat(locale, {
		hour: "numeric",
		minute: "2-digit",
	})
		.format(end)
		.replace(/\u202f/g, " ");
}

export function nextEpisodeNote(
	next: NextEpisode | null | undefined,
	today: string,
): string | null {
	const airDate = isoDateText(next?.air_date).slice(0, 10);
	if (!next || !airDate || airDate < today) return null;
	const daysAway = Math.round(
		(Date.parse(airDate) - Date.parse(today)) / 86_400_000,
	);
	const isThisYearOrNear = daysAway < 180;
	const when =
		daysAway === 0
			? "today"
			: daysAway === 1
				? "tomorrow"
				: new Intl.DateTimeFormat("en-US", {
						weekday: isThisYearOrNear ? "long" : undefined,
						month: "long",
						day: "numeric",
						year: isThisYearOrNear ? undefined : "numeric",
						timeZone: "UTC",
					}).format(new Date(`${airDate}T00:00:00Z`));
	return `Season ${next.season_number}, episode ${next.episode_number} airs ${when}`;
}

function formatMoney(amount: number | null | undefined): string | null {
	if (!amount || amount < MIN_CREDIBLE_MONEY) return null;
	const inUnit = (unit: number, name: string) =>
		`$${(Math.round((amount / unit) * 10) / 10).toLocaleString("en-US")} ${name}`;
	if (amount >= 1e9) return inUnit(1e9, "billion");
	if (amount >= 1e6) return inUnit(1e6, "million");
	return `$${amount.toLocaleString("en-US")}`;
}

function earliestRelease(
	json: ListingFactsJson | null,
	region: string | null,
	types: readonly number[],
): string | null {
	const local = json?.release_dates?.results?.find(
		(r) => r.iso_3166_1 === region,
	);
	const dates = (local?.release_dates ?? [])
		.filter((d) => d.type != null && types.includes(d.type) && d.release_date)
		.map((d) => isoDateText(d.release_date))
		.toSorted();
	return formatHeroDate(dates[0]);
}

function originalTitleValue(
	title: string,
	originalTitle: string | null,
): string | null {
	const original = originalTitle?.trim();
	return original && original !== title.trim() ? original : null;
}

function joinNames(names: readonly (string | null | undefined)[]): string {
	return [
		...new Set(names.filter((n): n is string => Boolean(n?.trim()))),
	].join(", ");
}

function sharedRows(json: ListingFactsJson | null): [string, string | null][] {
	const themes = listingKeywordNames(json)
		.filter((name) => name !== AFTER_CREDITS && name !== DURING_CREDITS)
		.slice(0, THEMES_SHOWN)
		.map((name, i) =>
			i === 0 ? name.charAt(0).toUpperCase() + name.slice(1) : name,
		);
	return [
		[
			"Languages",
			joinNames(
				(json?.spoken_languages ?? []).map((l) => l.english_name || l.name),
			),
		],
		[
			"Made in",
			joinNames(
				(json?.production_countries ?? []).map((c) =>
					heroCountryName(c.iso_3166_1),
				),
			),
		],
		["Themes", joinNames(themes)],
	];
}

function toRows(entries: readonly [string, string | null][]): FactRow[] {
	return entries.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}

export function movieFactRows({
	title,
	originalTitle,
	region,
	json,
}: {
	title: string;
	originalTitle: string | null;
	region: string | null;
	json: ListingFactsJson | null;
}): FactRow[] {
	return toRows([
		["Original title", originalTitleValue(title, originalTitle)],
		[
			"In theaters",
			earliestRelease(json, region, [THEATRICAL]) ??
				earliestRelease(json, region, [THEATRICAL_LIMITED]),
		],
		[
			"At home",
			earliestRelease(json, region, [DIGITAL]) ??
				earliestRelease(json, region, [PHYSICAL]),
		],
		["Budget", formatMoney(json?.budget)],
		["Box office", formatMoney(json?.revenue)],
		...sharedRows(json),
	]);
}

export function tvFactRows({
	title,
	originalTitle,
	firstAirDate,
	lastAirDate,
	json,
}: {
	title: string;
	originalTitle: string | null;
	firstAirDate: string | Date | null;
	lastAirDate: string | Date | null;
	json: ListingFactsJson | null;
}): FactRow[] {
	const hasEnded = json?.status === "Ended" || json?.status === "Canceled";
	return toRows([
		["Original title", originalTitleValue(title, originalTitle)],
		["First aired", formatHeroDate(firstAirDate)],
		["Ended", hasEnded ? formatHeroDate(lastAirDate) : null],
		...sharedRows(json),
	]);
}

function webUrl(value: string | null | undefined): string | null {
	if (!value) return null;
	try {
		const url = new URL(value);
		return url.protocol === "https:" || url.protocol === "http:"
			? url.href
			: null;
	} catch {
		return null;
	}
}

export function listingExternalLinks(
	json: ListingFactsJson | null,
): { label: string; url: string }[] {
	const site = webUrl(json?.homepage);
	const imdbId = json?.imdb_id ?? json?.external_ids?.imdb_id ?? "";
	return [
		...(site ? [{ label: "Official site", url: site }] : []),
		...(/^tt\d+$/.test(imdbId)
			? [{ label: "IMDb", url: `https://www.imdb.com/title/${imdbId}/` }]
			: []),
	];
}
