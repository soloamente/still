/**
 * Recognises film, show and people links in pasted text. Addresses are only
 * ever read as text here: nothing in this file, or on the server, opens them.
 */

export type CatalogueLinkTarget =
	| { source: "tmdb"; kind: "movie" | "tv" | "person"; tmdbId: number }
	| { source: "imdb"; imdbId: string }
	| { source: "letterboxd"; slug: string };

export type PastedCatalogueLink = {
	/** Where the address sits inside the pasted text. */
	start: number;
	end: number;
	target: CatalogueLinkTarget;
};

/** Longer pastes are prose or whole documents, not someone sharing a title. */
const MAX_SCANNED_PASTE_LENGTH = 4000;
const MAX_TMDB_ID = 2_147_483_647;

const LEADING_PUNCTUATION = /^[<([{"'“‘]+/;
const TRAILING_PUNCTUATION = /[>)\]}"'”’.,;:!?]+$/;
const SENSE_PATH = /^\/(movies|tv|people)\/(\d+)(?:[/-]|$)/;
const TMDB_PATH = /^\/(movie|tv|person)\/(\d+)(?:[/-]|$)/;
const IMDB_PATH =
	/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:title|name)\/((?:tt|nm)\d{7,10})(?:\/|$)/i;
const LETTERBOXD_PATH = /^\/(?:[\w-]+\/)?film\/([a-z0-9-]+)(?:\/|$)/i;

const SENSE_KINDS = { movies: "movie", tv: "tv", people: "person" } as const;

function tmdbTarget(
	kind: "movie" | "tv" | "person",
	rawId: string,
): CatalogueLinkTarget | null {
	const tmdbId = Number(rawId);
	if (!Number.isSafeInteger(tmdbId) || tmdbId <= 0 || tmdbId > MAX_TMDB_ID) {
		return null;
	}
	return { source: "tmdb", kind, tmdbId };
}

function parseAddress(raw: string): URL | null {
	const hasScheme = /^https?:\/\//i.test(raw);
	if (!hasScheme && !/^[a-z0-9.-]+(?::\d+)?\//i.test(raw)) return null;
	try {
		return new URL(hasScheme ? raw : `https://${raw}`);
	} catch {
		return null;
	}
}

/** `senseHost` is the host the app is running on, e.g. `window.location.host`. */
export function catalogueLinkTarget(
	raw: string,
	senseHost: string,
): CatalogueLinkTarget | null {
	const url = parseAddress(raw);
	if (!url) return null;
	const path = url.pathname;

	if (url.host === senseHost.toLowerCase()) {
		const match = SENSE_PATH.exec(path);
		if (!match) return null;
		return tmdbTarget(
			SENSE_KINDS[match[1] as keyof typeof SENSE_KINDS],
			match[2] ?? "",
		);
	}

	switch (url.hostname.replace(/^(?:www|m)\./, "")) {
		case "themoviedb.org": {
			const match = TMDB_PATH.exec(path);
			if (!match) return null;
			return tmdbTarget(match[1] as "movie" | "tv" | "person", match[2] ?? "");
		}
		case "imdb.com": {
			const imdbId = IMDB_PATH.exec(path)?.[1]?.toLowerCase();
			return imdbId ? { source: "imdb", imdbId } : null;
		}
		case "letterboxd.com": {
			const slug = LETTERBOXD_PATH.exec(path)?.[1]?.toLowerCase();
			return slug ? { source: "letterboxd", slug } : null;
		}
		default:
			return null;
	}
}

/** The one title or person link in a paste; `null` when there are none or several. */
export function findPastedCatalogueLink(
	pasted: string,
	senseHost: string,
): PastedCatalogueLink | null {
	if (pasted.length > MAX_SCANNED_PASTE_LENGTH) return null;
	let found: PastedCatalogueLink | null = null;
	for (const match of pasted.matchAll(/\S+/g)) {
		const word = match[0];
		const lead = LEADING_PUNCTUATION.exec(word)?.[0].length ?? 0;
		const address = word.slice(lead).replace(TRAILING_PUNCTUATION, "");
		const target = catalogueLinkTarget(address, senseHost);
		if (!target) continue;
		if (found) return null;
		const start = match.index + lead;
		found = { start, end: start + address.length, target };
	}
	return found;
}
