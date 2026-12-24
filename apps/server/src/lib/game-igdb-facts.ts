/** Reference facts for the Info tab: releases, languages, age ratings, links. */

export type GameRelease = {
	/** IGDB platform name, e.g. "PlayStation 5". */
	platform: string;
	/** First release on that platform in any region, `YYYY-MM-DD`. */
	date: string;
};

export type GameAgeRating = { board: string; label: string };

export type GameLanguage = {
	name: string;
	audio: boolean;
	subtitles: boolean;
	interface: boolean;
};

export type GameLinkKind =
	| "official"
	| "wiki"
	| "wikipedia"
	| "reddit"
	| "discord"
	| "youtube"
	| "twitch";

export type GameLink = { kind: GameLinkKind; url: string };

/** `id` is the IGDB company, so a credit can open that company's games. */
export type GameCompany = {
	id: number;
	name: string;
	logoUrl: string | null;
	developer: boolean;
	publisher: boolean;
};

/** Mirrored in web `game-extras-client.ts`. */
export type GameFacts = {
	companies: GameCompany[];
	themes: string[];
	engines: string[];
	releases: GameRelease[];
	ageRatings: GameAgeRating[];
	languages: GameLanguage[];
	links: GameLink[];
};

type Named = { name?: string | null };

export type IgdbFactsPayload = {
	involved_companies?: {
		company?: {
			id?: number;
			name?: string | null;
			logo?: { image_id?: string | null } | null;
		} | null;
		developer?: boolean;
		publisher?: boolean;
	}[];
	themes?: Named[];
	game_engines?: Named[];
	release_dates?: { date?: number | null; platform?: Named | null }[];
	age_ratings?: {
		organization?: Named | null;
		rating_category?: { rating?: string | null } | null;
	}[];
	language_supports?: {
		language?: Named | null;
		language_support_type?: Named | null;
	}[];
	websites?: { url?: string | null; type?: { type?: string | null } | null }[];
};

export const IGDB_FACTS_FIELDS = [
	"involved_companies.company.name",
	"involved_companies.company.logo.image_id",
	"involved_companies.developer",
	"involved_companies.publisher",
	"themes.name",
	"game_engines.name",
	"release_dates.date",
	"release_dates.platform.name",
	"age_ratings.organization.name",
	"age_ratings.rating_category.rating",
	"language_supports.language.name",
	"language_supports.language_support_type.name",
	"websites.url",
	"websites.type.type",
] as const;

/** Trimmed, unique names in the order IGDB sent them. */
export function uniqueNames(list: readonly Named[] | undefined): string[] {
	return [
		...new Set(
			(list ?? [])
				.map((entry) => entry.name?.trim())
				.filter((name): name is string => Boolean(name)),
		),
	];
}

export function mapGameReleases(
	rows: IgdbFactsPayload["release_dates"],
): GameRelease[] {
	const earliest = new Map<string, number>();
	for (const row of rows ?? []) {
		const platform = row.platform?.name?.trim();
		if (!platform || row.date == null || !Number.isFinite(row.date)) continue;
		const known = earliest.get(platform);
		if (known == null || row.date < known) earliest.set(platform, row.date);
	}
	return [...earliest]
		.sort(([, a], [, b]) => a - b)
		.map(([platform, seconds]) => ({
			platform,
			date: new Date(seconds * 1000).toISOString().slice(0, 10),
		}));
}

/** The two boards most readers know lead; the rest are left out. */
const AGE_RATING_BOARDS = ["ESRB", "PEGI"] as const;

export function mapGameAgeRatings(
	rows: IgdbFactsPayload["age_ratings"],
): GameAgeRating[] {
	return AGE_RATING_BOARDS.flatMap((board) => {
		const label = rows
			?.find((row) => row.organization?.name === board)
			?.rating_category?.rating?.trim();
		return label ? [{ board, label }] : [];
	});
}

export function mapGameLanguages(
	rows: IgdbFactsPayload["language_supports"],
): GameLanguage[] {
	const byName = new Map<string, GameLanguage>();
	for (const row of rows ?? []) {
		const name = row.language?.name?.trim();
		const support = row.language_support_type?.name?.trim().toLowerCase();
		if (!name || !support) continue;
		const known = byName.get(name) ?? {
			name,
			audio: false,
			subtitles: false,
			interface: false,
		};
		byName.set(name, {
			...known,
			audio: known.audio || support === "audio",
			subtitles: known.subtitles || support === "subtitles",
			interface: known.interface || support === "interface",
		});
	}
	return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** IGDB website type → our kind and the hosts it may point at (`null` = any). */
const LINK_KINDS: readonly {
	type: string;
	kind: GameLinkKind;
	hosts: readonly string[] | null;
}[] = [
	{ type: "official website", kind: "official", hosts: null },
	{ type: "community wiki", kind: "wiki", hosts: null },
	{ type: "wikipedia", kind: "wikipedia", hosts: ["wikipedia.org"] },
	{ type: "subreddit", kind: "reddit", hosts: ["reddit.com"] },
	{ type: "discord", kind: "discord", hosts: ["discord.gg", "discord.com"] },
	{ type: "youtube", kind: "youtube", hosts: ["youtube.com", "youtu.be"] },
	{ type: "twitch", kind: "twitch", hosts: ["twitch.tv"] },
];

function safeLinkUrl(
	raw: string | null | undefined,
	hosts: readonly string[] | null,
): string | null {
	if (!raw) return null;
	try {
		const url = new URL(raw);
		if (url.protocol !== "https:" && url.protocol !== "http:") return null;
		const allowed =
			hosts == null ||
			hosts.some(
				(host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
			);
		return allowed ? url.toString() : null;
	} catch {
		return null;
	}
}

/** One link per kind, official site first. Stores live on Where to buy. */
export function mapGameLinks(rows: IgdbFactsPayload["websites"]): GameLink[] {
	return LINK_KINDS.flatMap(({ type, kind, hosts }) => {
		for (const row of rows ?? []) {
			if (row.type?.type?.trim().toLowerCase() !== type) continue;
			const url = safeLinkUrl(row.url, hosts);
			if (url) return [{ kind, url }];
		}
		return [];
	});
}

/** Developers and publishers only; IGDB also lists porting and support work. */
export function mapGameCompanies(
	rows: IgdbFactsPayload["involved_companies"],
): GameCompany[] {
	const byId = new Map<number, GameCompany>();
	for (const row of rows ?? []) {
		const id = row.company?.id;
		const name = row.company?.name?.trim();
		if (id == null || !name || (!row.developer && !row.publisher)) continue;
		const known = byId.get(id);
		const imageId = row.company?.logo?.image_id?.trim();
		byId.set(id, {
			id,
			name,
			logoUrl: imageId
				? `https://images.igdb.com/igdb/image/upload/t_logo_med/${imageId}.png`
				: null,
			developer: Boolean(known?.developer || row.developer),
			publisher: Boolean(known?.publisher || row.publisher),
		});
	}
	return [...byId.values()];
}

export function mapGameFacts(payload: IgdbFactsPayload): GameFacts {
	return {
		companies: mapGameCompanies(payload.involved_companies),
		themes: uniqueNames(payload.themes),
		engines: uniqueNames(payload.game_engines),
		releases: mapGameReleases(payload.release_dates),
		ageRatings: mapGameAgeRatings(payload.age_ratings),
		languages: mapGameLanguages(payload.language_supports),
		links: mapGameLinks(payload.websites),
	};
}
