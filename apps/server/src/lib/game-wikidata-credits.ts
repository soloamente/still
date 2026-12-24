export type GameCrewRole =
	| "director"
	| "writer"
	| "composer"
	| "designer"
	| "producer";
export type GameCreditPerson = {
	name: string;
	imageUrl: string | null;
	tmdbPersonId: number | null;
};
export type WikidataCastEntry = { character: string; actor: GameCreditPerson };
export type GameCrewEntry = { role: GameCrewRole } & GameCreditPerson;
export type WikidataCredits = {
	cast: WikidataCastEntry[];
	crew: GameCrewEntry[];
};

const CREW_PROPERTIES: readonly [string, GameCrewRole][] = [
	["P57", "director"],
	["P58", "writer"],
	["P86", "composer"],
	["P287", "designer"],
	["P162", "producer"],
];
const CREW_ROLES = new Set<string>(CREW_PROPERTIES.map(([, role]) => role));
const SAFE_SLUG = /^[a-z0-9-]+$/;
/**
 * Not a real name: a bare item id with no English label (`Q123`), or a URL —
 * Wikidata's "unknown value" blank nodes come back as `…/.well-known/genid/…`.
 */
const UNLABELLED = /^(?:Q\d+|https?:\/\/\S+)$/i;

/** One query: cast on the game (P161 + P453), voice actors on character items (P1441 + P725), and crew. */
export function wikidataCreditsQuery(input: {
	steamAppId: number | null;
	igdbSlug: string | null;
}): string | null {
	let match: string | null = null;
	if (input.steamAppId != null && Number.isInteger(input.steamAppId)) {
		match = `?g wdt:P1733 "${input.steamAppId}" .`;
	} else if (input.igdbSlug && SAFE_SLUG.test(input.igdbSlug)) {
		match = `?g wdt:P5794 "${input.igdbSlug}" .`;
	}
	if (!match) return null;
	const crew = CREW_PROPERTIES.map(
		([prop, role]) =>
			// Humans only (Q5) — studios are often credited as producer.
			`{ ?g wdt:${prop} ?person . ?person wdt:P31 wd:Q5 . BIND("crew" AS ?kind) BIND("${role}" AS ?role) }`,
	).join(" UNION ");
	return `SELECT ?kind ?role ?personLabel ?charLabel ?tmdb ?img WHERE {
  ${match}
  { ?g p:P161 ?st . ?st ps:P161 ?person . OPTIONAL { ?st pq:P453 ?char } BIND("cast" AS ?kind) }
  UNION {
    ?char wdt:P1441 ?g ; p:P725 ?vs . ?vs ps:P725 ?person .
    # Voice credits list every dub; keep English (Q1860) and untagged ones.
    OPTIONAL { ?vs pq:P407 ?lang }
    FILTER(!BOUND(?lang) || ?lang = wd:Q1860)
    BIND("cast" AS ?kind)
  }
  UNION ${crew}
  OPTIONAL { ?person wdt:P4985 ?tmdb }
  OPTIONAL { ?person wdt:P18 ?img }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
} LIMIT 300`;
}

/** Commons `Special:FilePath` only, upgraded to https with a portrait width. */
export function commonsImageUrl(raw: string | null | undefined): string | null {
	if (!raw) return null;
	try {
		const url = new URL(raw);
		if (url.hostname !== "commons.wikimedia.org") return null;
		if (!url.pathname.startsWith("/wiki/Special:FilePath/")) return null;
		url.protocol = "https:";
		url.search = "?width=400";
		return url.toString();
	} catch {
		return null;
	}
}

type Binding = Record<string, { value?: string } | undefined>;

function label(binding: Binding, key: string): string | null {
	const value = binding[key]?.value?.trim();
	return value && !UNLABELLED.test(value) ? value : null;
}

function person(binding: Binding, name: string): GameCreditPerson {
	const tmdb = Number.parseInt(binding.tmdb?.value ?? "", 10);
	return {
		name,
		imageUrl: commonsImageUrl(binding.img?.value),
		tmdbPersonId: Number.isInteger(tmdb) && tmdb > 0 ? tmdb : null,
	};
}

/** `null` means the response was unusable (do not cache); empty lists mean Wikidata has nothing. */
export function parseWikidataCredits(json: unknown): WikidataCredits | null {
	const bindings = (json as { results?: { bindings?: unknown } } | null)
		?.results?.bindings;
	if (!Array.isArray(bindings)) return null;
	const cast = new Map<string, WikidataCastEntry>();
	const crew = new Map<string, GameCrewEntry>();
	for (const binding of bindings as Binding[]) {
		const name = label(binding, "personLabel");
		if (!name) continue;
		if (binding.kind?.value === "cast") {
			const character = label(binding, "charLabel");
			if (!character) continue;
			const key = `${character}|${name}`;
			const existing = cast.get(key);
			if (!existing || (!existing.actor.imageUrl && binding.img?.value)) {
				cast.set(key, { character, actor: person(binding, name) });
			}
		} else if (binding.kind?.value === "crew") {
			const role = binding.role?.value ?? "";
			if (!CREW_ROLES.has(role)) continue;
			const key = `${role}|${name}`;
			if (!crew.has(key)) {
				crew.set(key, { role: role as GameCrewRole, ...person(binding, name) });
			}
		}
	}
	return { cast: [...cast.values()], crew: [...crew.values()] };
}
