import {
	curatedTagBySlug,
	findCuratedSuggestions,
	SEARCH_CURATED_TAGS,
} from "@/lib/search-curated-tags";
import type { SearchDialogStreamingProvider } from "@/lib/search-dialog-streaming-providers";
import {
	streamingProviderNameMatchesToken,
	streamingProviderSearchTokens,
	streamingProviderSuggestionMatchScore,
} from "@/lib/search-dialog-streaming-providers";
import {
	type SearchDialogStudio,
	studioNameMatchesToken,
	studioSearchTokens,
	studioSuggestionMatchScore,
} from "@/lib/search-dialog-studios";

/** Cap autocomplete length while leaving room for the full curated studio rail. */
const TAG_SUGGESTION_STUDIO_LIMIT = 22;
const TAG_SUGGESTION_STREAMING_LIMIT = 14;
const TAG_SUGGESTION_TOTAL_LIMIT = 28;

export type GameFacetKind =
	| "genre"
	| "theme"
	| "engine"
	| "mode"
	| "perspective"
	| "age";

export type MusicFacetKind = "genre" | "label";

export type SearchDialogGenre = { id: number; name: string };

/** Committed filter chip in the home search token field. */
export type SearchTag =
	| {
			kind: "studio";
			id: number;
			name: string;
			logoUrl: string | null;
			/**
			 * Omitted studios are film companies. Game studios stay off TMDb. A
			 * network is where a show first aired: its own TMDb ids, shows only.
			 */
			catalogue?: "film" | "game" | "network";
	  }
	| { kind: "streaming"; id: number; name: string; logoUrl: string | null }
	| { kind: "media"; listingKind: "movie" | "tv" | "game" }
	| { kind: "genre"; id: number; name: string; listingKind: "movie" | "tv" }
	| { kind: "curated"; slug: string; label: string }
	/** Games only, matched by IGDB name; `age` reads "PEGI 18". */
	| { kind: "gameFacet"; facet: GameFacetKind; name: string }
	/** Music only, matched by name. */
	| { kind: "musicFacet"; facet: MusicFacetKind; name: string }
	| { kind: "lists" };

/** One row in the Tab-completion menu. */
export type TagSuggestion =
	| {
			kind: "studio";
			id: number;
			name: string;
			logoUrl: string | null;
			label: string;
			catalogue?: "film" | "game";
	  }
	| {
			kind: "streaming";
			id: number;
			name: string;
			logoUrl: string | null;
			label: string;
	  }
	| { kind: "media"; listingKind: "movie" | "tv" | "game"; label: string }
	| {
			kind: "genre";
			id: number;
			name: string;
			listingKind: "movie" | "tv";
			label: string;
	  }
	| { kind: "curated"; slug: string; label: string }
	| { kind: "lists"; label: string };

const MEDIA_MOVIE = ["movie", "movies", "film", "films"] as const;
const MEDIA_TV = ["tv", "show", "shows"] as const;
const LISTS = ["list", "lists"] as const;

/** Prefix, substring, or word-start match for TMDb genre names in the token field. */
export function genreNameMatchesToken(name: string, token: string): boolean {
	const q = token.trim().toLowerCase();
	if (!q) return false;
	const lower = name.toLowerCase();
	if (lower.startsWith(q)) return true;
	if (q.length >= 2 && lower.includes(q)) return true;
	return lower
		.split(/[\s&/+-]+/)
		.some((word) => word.length > 0 && word.startsWith(q));
}

/**
 * Game companies and networks carry their own logo. Looking theirs up by name or
 * by film company id finds somebody else's.
 */
export function studioUsesOwnLogo(
	tag: Pick<Extract<SearchTag, { kind: "studio" }>, "catalogue">,
): boolean {
	return tag.catalogue === "game" || tag.catalogue === "network";
}

/** Stable React key for a committed tag pill. */
export function searchTagKey(tag: SearchTag): string {
	if (tag.kind === "studio") {
		return tag.catalogue === "network"
			? `network-${tag.id}`
			: `studio-${tag.id}`;
	}
	if (tag.kind === "streaming") return `streaming-${tag.id}`;
	if (tag.kind === "media") return `media-${tag.listingKind}`;
	if (tag.kind === "genre") return `genre-${tag.listingKind}-${tag.id}`;
	if (tag.kind === "curated") return `curated-${tag.slug}`;
	if (tag.kind === "gameFacet") return `game-${tag.facet}-${tag.name}`;
	if (tag.kind === "musicFacet") return `music-${tag.facet}-${tag.name}`;
	return "lists";
}

/** Derived catalogue mode from committed tags (used by search hooks). */
export function deriveSearchState(tags: SearchTag[]) {
	const studio = tags.find(
		(t): t is Extract<SearchTag, { kind: "studio" }> => t.kind === "studio",
	);
	const streaming = tags.find(
		(t): t is Extract<SearchTag, { kind: "streaming" }> =>
			t.kind === "streaming",
	);
	const media = tags.find(
		(t): t is Extract<SearchTag, { kind: "media" }> => t.kind === "media",
	);
	const lists = tags.some((t) => t.kind === "lists");
	return {
		studioId: studio && studio.catalogue !== "network" ? studio.id : null,
		streamingProviderId: streaming?.id ?? null,
		listingKind: (media?.listingKind ?? "movie") as "movie" | "tv" | "game",
		resultMode: lists ? ("lists" as const) : ("catalogue" as const),
	};
}

export type CatalogueFilterBundle = ReturnType<typeof deriveSearchState> & {
	/** Set only while searching shows. */
	networkId: number | null;
	genreIds: number[];
	keywordIds: number[];
	/** `genre:Adventure` filters for the games search; empty on films and shows. */
	gameFacets: string[];
	/** The Adult tag: adult films and shows only. */
	adultOnly: boolean;
};

/** The curated Adult tag, the one catalogue filter that games share. */
export function isAdultTag(tag: SearchTag): boolean {
	return (
		tag.kind === "curated" && curatedTagBySlug(tag.slug)?.adultOnly === true
	);
}

/** Merge explicit genre pills + curated rules into TMDb discover AND params. */
export function deriveCatalogueFilterBundle(
	tags: SearchTag[],
	listingKindOverride?: "movie" | "tv" | "game",
): CatalogueFilterBundle {
	const base = deriveSearchState(tags);
	const hasMediaTag = tags.some((t) => t.kind === "media");
	const listingKind = hasMediaTag
		? base.listingKind
		: (listingKindOverride ?? base.listingKind);
	const genreIds: number[] = [];
	const keywordIds: number[] = [];

	for (const tag of tags) {
		if (tag.kind === "genre") {
			if (!genreIds.includes(tag.id)) genreIds.push(tag.id);
		}
		if (tag.kind === "curated") {
			const def = curatedTagBySlug(tag.slug);
			if (!def) continue;
			const rules = listingKind === "tv" ? def.tv : def.movie;
			for (const id of rules.genreIds) {
				if (!genreIds.includes(id)) genreIds.push(id);
			}
			for (const id of rules.keywordIds) {
				if (!keywordIds.includes(id)) keywordIds.push(id);
			}
		}
	}

	const studio = tags.find(
		(tag): tag is Extract<SearchTag, { kind: "studio" }> =>
			tag.kind === "studio",
	);
	const hasAdultTag = tags.some(isAdultTag);
	const gameFacets = tags.flatMap((tag) =>
		tag.kind === "gameFacet" ? [`${tag.facet}:${tag.name}`] : [],
	);
	return {
		...base,
		studioId: studioIdForListing(studio, listingKind),
		networkId:
			listingKind === "tv" && studio?.catalogue === "network"
				? studio.id
				: null,
		listingKind,
		genreIds,
		keywordIds,
		gameFacets:
			listingKind === "game"
				? [...gameFacets, ...(hasAdultTag ? ["theme:Erotic"] : [])]
				: [],
		adultOnly: hasAdultTag && listingKind !== "game",
	};
}

/** Film company ids stay on films and shows. Game company ids stay on games. */
function studioIdForListing(
	studio: Extract<SearchTag, { kind: "studio" }> | undefined,
	listingKind: "movie" | "tv" | "game",
): number | null {
	if (!studio) return null;
	const catalogue = studio.catalogue ?? "film";
	if (listingKind === "game") return catalogue === "game" ? studio.id : null;
	return catalogue === "film" ? studio.id : null;
}

/** Below this a curated tag would claim too much: "a" should still reach A24. */
const CURATED_LEAD_MIN_LENGTH = 3;

/**
 * A name typed in full beats longer names that start with it, and our own
 * shortcuts beat channels: "anime" is Anime, not "Anime Generation Amazon Channel".
 */
function leadsTagSuggestions(row: TagSuggestion, query: string): boolean {
	if (row.label.toLowerCase() === query) return true;
	return row.kind === "curated" && query.length >= CURATED_LEAD_MIN_LENGTH;
}

/** Rank autocomplete rows for the active input token (prefix match). */
export function rankTagSuggestions(
	token: string,
	studios: SearchDialogStudio[],
	genres: SearchDialogGenre[],
	listingKind: "movie" | "tv",
	existingTags: SearchTag[],
	streamingProviders: SearchDialogStreamingProvider[] = [],
	showsAdultContent = false,
): TagSuggestion[] {
	const q = token.trim().toLowerCase();
	if (!q) return [];

	const hasStudio = existingTags.some((t) => t.kind === "studio");
	const hasStreaming = existingTags.some((t) => t.kind === "streaming");
	const hasMedia = existingTags.some((t) => t.kind === "media");
	const hasLists = existingTags.some((t) => t.kind === "lists");
	const out: TagSuggestion[] = [];

	if (hasLists) return out;

	const studioRows: TagSuggestion[] = [];
	if (!hasStudio) {
		for (const s of studios) {
			if (!studioNameMatchesToken(s, token)) continue;
			studioRows.push({
				kind: "studio",
				id: s.id,
				name: s.name,
				logoUrl: s.logoUrl,
				label: s.name,
				...(s.catalogue === "game" ? { catalogue: "game" as const } : {}),
			});
		}
		studioRows.sort((a, b) => {
			if (a.kind !== "studio" || b.kind !== "studio") return 0;
			const scoreDelta =
				studioSuggestionMatchScore(
					{ id: b.id, name: b.name, logoUrl: b.logoUrl },
					token,
				) -
				studioSuggestionMatchScore(
					{ id: a.id, name: a.name, logoUrl: a.logoUrl },
					token,
				);
			if (scoreDelta !== 0) return scoreDelta;
			return a.name.localeCompare(b.name);
		});
		out.push(...studioRows.slice(0, TAG_SUGGESTION_STUDIO_LIMIT));
	}

	const streamingRows: TagSuggestion[] = [];
	if (!hasStreaming) {
		for (const p of streamingProviders) {
			if (!streamingProviderNameMatchesToken(p, token)) continue;
			streamingRows.push({
				kind: "streaming",
				id: p.id,
				name: p.name,
				logoUrl: p.logoUrl,
				label: p.name,
			});
		}
		streamingRows.sort((a, b) => {
			if (a.kind !== "streaming" || b.kind !== "streaming") return 0;
			const scoreDelta =
				streamingProviderSuggestionMatchScore(
					{ id: b.id, name: b.name, logoUrl: b.logoUrl },
					token,
				) -
				streamingProviderSuggestionMatchScore(
					{ id: a.id, name: a.name, logoUrl: a.logoUrl },
					token,
				);
			if (scoreDelta !== 0) return scoreDelta;
			return a.name.localeCompare(b.name);
		});
		out.push(...streamingRows.slice(0, TAG_SUGGESTION_STREAMING_LIMIT));
	}

	for (const g of genres) {
		const committed = existingTags.some(
			(t) => t.kind === "genre" && t.id === g.id,
		);
		if (committed) continue;
		if (genreNameMatchesToken(g.name, token)) {
			out.push({
				kind: "genre",
				id: g.id,
				name: g.name,
				listingKind,
				label: g.name,
			});
		}
	}

	for (const c of findCuratedSuggestions(token, showsAdultContent)) {
		const committed = existingTags.some(
			(t) => t.kind === "curated" && t.slug === c.slug,
		);
		if (committed) continue;
		out.push({ kind: "curated", slug: c.slug, label: c.label });
	}

	if (!hasMedia) {
		if (MEDIA_MOVIE.some((w) => w.startsWith(q))) {
			out.push({ kind: "media", listingKind: "movie", label: "Films" });
		}
		if (MEDIA_TV.some((w) => w.startsWith(q))) {
			out.push({ kind: "media", listingKind: "tv", label: "TV shows" });
		}
	}

	if (LISTS.some((w) => w.startsWith(q))) {
		out.push({ kind: "lists", label: "Lists" });
	}

	const leads = out.filter((row) => leadsTagSuggestions(row, q));
	const rest = out.filter((row) => !leadsTagSuggestions(row, q));
	return [...leads, ...rest].slice(0, TAG_SUGGESTION_TOTAL_LIMIT);
}

/**
 * The People tab searches names, so film filters must not claim what is typed:
 * a suggestion takes over Tab and the arrow keys. Only the Lists mode stays.
 */
export function rankPeopleTabSuggestions(
	token: string,
	existingTags: SearchTag[],
): TagSuggestion[] {
	return rankTagSuggestions(token, [], [], "movie", existingTags).filter(
		(suggestion) => suggestion.kind === "lists",
	);
}

export function suggestionToTag(suggestion: TagSuggestion): SearchTag {
	if (suggestion.kind === "studio") {
		return {
			kind: "studio",
			id: suggestion.id,
			name: suggestion.name,
			logoUrl: suggestion.logoUrl,
			...(suggestion.catalogue === "game"
				? { catalogue: "game" as const }
				: {}),
		};
	}
	if (suggestion.kind === "streaming") {
		return {
			kind: "streaming",
			id: suggestion.id,
			name: suggestion.name,
			logoUrl: suggestion.logoUrl,
		};
	}
	if (suggestion.kind === "media") {
		return { kind: "media", listingKind: suggestion.listingKind };
	}
	if (suggestion.kind === "genre") {
		return {
			kind: "genre",
			id: suggestion.id,
			name: suggestion.name,
			listingKind: suggestion.listingKind,
		};
	}
	if (suggestion.kind === "curated") {
		return { kind: "curated", slug: suggestion.slug, label: suggestion.label };
	}
	return { kind: "lists" };
}

/** Insert or replace a tag; lists mode clears catalogue tags. */
export function upsertTag(tags: SearchTag[], next: SearchTag): SearchTag[] {
	if (next.kind === "lists") return [next];

	const withoutLists = tags.filter((t) => t.kind !== "lists");

	if (next.kind === "studio") {
		return [...withoutLists.filter((t) => t.kind !== "studio"), next];
	}
	if (next.kind === "streaming") {
		return [...withoutLists.filter((t) => t.kind !== "streaming"), next];
	}
	if (next.kind === "media") {
		return [...withoutLists.filter((t) => t.kind !== "media"), next];
	}
	if (next.kind === "genre") {
		return [
			...withoutLists.filter(
				(t) =>
					!(
						t.kind === "genre" &&
						t.id === next.id &&
						t.listingKind === next.listingKind
					),
			),
			next,
		];
	}
	if (next.kind === "curated") {
		return [
			...withoutLists.filter(
				(t) => !(t.kind === "curated" && t.slug === next.slug),
			),
			next,
		];
	}

	if (next.kind === "gameFacet") {
		const key = searchTagKey(next);
		return [...withoutLists.filter((t) => searchTagKey(t) !== key), next];
	}

	return withoutLists;
}

/** Middle-dot separator for recent-search round-trip (tags then trailing free text). */
export const STRUCTURED_QUERY_SEP = " · ";

const ADULT_TAG_TOKEN = "tag:adult";

/** Stable `?search=` token — studio id survives without the curated studio list. */
function tagSegmentLabel(tag: SearchTag): string {
	if (tag.kind === "studio") {
		return `${tag.catalogue === "network" ? "network" : "studio"}:${tag.id}`;
	}
	if (tag.kind === "streaming") return `streaming:${tag.id}`;
	if (tag.kind === "media") {
		if (tag.listingKind === "movie") return "Films";
		if (tag.listingKind === "game") return "Games";
		return "TV shows";
	}
	if (tag.kind === "genre") return tag.name;
	// "adult" is also a word people search for, so this tag needs its own token.
	if (isAdultTag(tag)) return ADULT_TAG_TOKEN;
	if (tag.kind === "curated") return tag.label;
	if (tag.kind === "gameFacet" || tag.kind === "musicFacet") return tag.name;
	return "Lists";
}

/** Patron-facing chip copy — names, not `studio:41077` tokens. */
export function displayTagSegmentLabel(tag: SearchTag): string {
	if (tag.kind === "studio") return tag.name;
	if (tag.kind === "streaming") return tag.name;
	if (tag.kind === "media") {
		if (tag.listingKind === "movie") return "Films";
		if (tag.listingKind === "game") return "Games";
		return "TV shows";
	}
	if (tag.kind === "genre") return tag.name;
	if (tag.kind === "curated") return tag.label;
	if (tag.kind === "gameFacet" || tag.kind === "musicFacet") return tag.name;
	return "Lists";
}

/** Persisted recent row: committed tags in order, then optional free-text token. */
export function serializeStructuredQuery(
	tags: SearchTag[],
	freeText: string,
): string {
	const segments: string[] = [];
	for (const tag of tags) {
		segments.push(tagSegmentLabel(tag));
	}
	const ft = freeText.trim();
	if (ft) segments.push(ft);
	return segments.join(STRUCTURED_QUERY_SEP);
}

export type ParsedRecentStructuredQuery = {
	tags: SearchTag[];
	freeText: string;
};

export type ParseRecentOptions = {
	movieGenres?: SearchDialogGenre[];
	tvGenres?: SearchDialogGenre[];
	streamingProviders?: SearchDialogStreamingProvider[];
};

function findGenreByName(
	name: string,
	movieGenres: SearchDialogGenre[],
	tvGenres: SearchDialogGenre[],
): SearchTag | null {
	const lower = name.toLowerCase();
	for (const g of movieGenres) {
		if (g.name.toLowerCase() === lower) {
			return { kind: "genre", id: g.id, name: g.name, listingKind: "movie" };
		}
	}
	for (const g of tvGenres) {
		if (g.name.toLowerCase() === lower) {
			return { kind: "genre", id: g.id, name: g.name, listingKind: "tv" };
		}
	}
	return null;
}

/** Parses middle-dot segments into tags + trailing free text. */
function parseStructuredQuerySegments(
	segments: string[],
	studios: SearchDialogStudio[],
	options: ParseRecentOptions,
): ParsedRecentStructuredQuery {
	const movieGenres = options.movieGenres ?? [];
	const tvGenres = options.tvGenres ?? [];
	const streamingProviders = options.streamingProviders ?? [];
	const tags: SearchTag[] = [];
	let freeText = "";

	for (let i = 0; i < segments.length; i++) {
		const seg = segments[i];
		if (!seg) continue;
		const lower = seg.toLowerCase();

		if (!tags.some((t) => t.kind === "studio")) {
			// Stable committed-search token — parses before `/api/movies/studios` hydrates.
			const studioIdMatch = /^studio:(\d+)$/i.exec(seg);
			if (studioIdMatch) {
				const id = Number(studioIdMatch[1]);
				if (Number.isFinite(id) && id > 0) {
					const known = studios.find((s) => s.id === id);
					tags.push({
						kind: "studio",
						id,
						name: known?.name ?? "Studio",
						logoUrl: known?.logoUrl ?? null,
					});
					continue;
				}
			}
			const networkId = Number(/^network:(\d+)$/i.exec(seg)?.[1]);
			if (networkId > 0) {
				tags.push({
					kind: "studio",
					id: networkId,
					name: "Network",
					logoUrl: null,
					catalogue: "network",
				});
				continue;
			}
			const studio = studios.find(
				(s) =>
					s.name.toLowerCase() === lower ||
					studioSearchTokens(s).some((t) => t === lower),
			);
			if (studio) {
				tags.push({
					kind: "studio",
					id: studio.id,
					name: studio.name,
					logoUrl: studio.logoUrl,
				});
				continue;
			}
		}

		if (!tags.some((t) => t.kind === "streaming")) {
			const streamingIdMatch = /^streaming:(\d+)$/i.exec(seg);
			if (streamingIdMatch) {
				const id = Number(streamingIdMatch[1]);
				if (Number.isFinite(id) && id > 0) {
					const known = streamingProviders.find((p) => p.id === id);
					tags.push({
						kind: "streaming",
						id,
						name: known?.name ?? "Streaming",
						logoUrl: known?.logoUrl ?? null,
					});
					continue;
				}
			}
			const platform = streamingProviders.find(
				(p) =>
					p.name.toLowerCase() === lower ||
					streamingProviderSearchTokens(p).some((t) => t === lower),
			);
			if (platform) {
				tags.push({
					kind: "streaming",
					id: platform.id,
					name: platform.name,
					logoUrl: platform.logoUrl,
				});
				continue;
			}
		}

		if (!tags.some((t) => t.kind === "media")) {
			if (
				lower === "films" ||
				lower === "film" ||
				lower === "movies" ||
				lower === "movie"
			) {
				tags.push({ kind: "media", listingKind: "movie" });
				continue;
			}
			if (
				lower === "tv shows" ||
				lower === "tv" ||
				lower === "shows" ||
				lower === "show"
			) {
				tags.push({ kind: "media", listingKind: "tv" });
				continue;
			}
			if (lower === "games" || lower === "game") {
				tags.push({ kind: "media", listingKind: "game" });
				continue;
			}
		}

		if (
			!tags.some((t) => t.kind === "lists") &&
			(lower === "lists" || lower === "list")
		) {
			tags.push({ kind: "lists" });
			continue;
		}

		const curated = SEARCH_CURATED_TAGS.find((c) =>
			c.adultOnly ? lower === ADULT_TAG_TOKEN : c.label.toLowerCase() === lower,
		);
		if (
			curated &&
			!tags.some((t) => t.kind === "curated" && t.slug === curated.slug)
		) {
			tags.push({ kind: "curated", slug: curated.slug, label: curated.label });
			continue;
		}

		const genreTag = findGenreByName(seg, movieGenres, tvGenres);
		if (genreTag?.kind === "genre") {
			const committed = tags.some(
				(t) =>
					t.kind === "genre" &&
					t.id === genreTag.id &&
					t.listingKind === genreTag.listingKind,
			);
			if (!committed) {
				tags.push(genreTag);
				continue;
			}
		}

		freeText = segments.slice(i).join(STRUCTURED_QUERY_SEP);
		break;
	}

	return { tags, freeText };
}

/**
 * Restore tags + free text from a recent chip. Legacy rows without the separator
 * still try a single studio/genre/curated token before falling back to plain text.
 */
export function parseRecentStructuredQuery(
	raw: string,
	studios: SearchDialogStudio[],
	options: ParseRecentOptions = {},
): ParsedRecentStructuredQuery {
	const trimmed = raw.trim();
	if (!trimmed) return { tags: [], freeText: "" };

	const segments = trimmed.includes(STRUCTURED_QUERY_SEP)
		? trimmed
				.split(STRUCTURED_QUERY_SEP)
				.map((s) => s.trim())
				.filter(Boolean)
		: [trimmed];

	const parsed = parseStructuredQuerySegments(segments, studios, options);
	if (!trimmed.includes(STRUCTURED_QUERY_SEP) && parsed.tags.length === 0) {
		return { tags: [], freeText: trimmed };
	}
	return parsed;
}
