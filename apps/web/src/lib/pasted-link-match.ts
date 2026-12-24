import {
	formatListingMention,
	formatPersonMention,
} from "@/lib/content-mentions";
import type { CatalogueLinkTarget } from "@/lib/pasted-catalogue-link";
import { fetchMoviesSearch } from "@/lib/still-api-fetch";
import { stillApiOrigin } from "@/lib/still-api-origin";

/** What a pasted link points at. Same shape as `GET /api/link-match`. */
export type PastedLinkMatch = {
	kind: "movie" | "tv" | "person";
	tmdbId: number;
	label: string;
	imageUrl: string | null;
	year: string | null;
};

type FilmSearchRow = {
	id: number;
	title: string;
	original_title?: string;
	release_date?: string;
	poster_url: string | null;
};

const KIND_LABELS = { movie: "Film", tv: "TV show", person: "Person" } as const;

export function pastedLinkMatchSubtitle(match: PastedLinkMatch): string {
	const kind = KIND_LABELS[match.kind];
	return match.year ? `${kind} · ${match.year}` : kind;
}

export function pastedLinkMatchToken(match: PastedLinkMatch): string {
	return match.kind === "person"
		? formatPersonMention({ name: match.label, tmdbPersonId: match.tmdbId })
		: formatListingMention({
				title: match.label,
				listingKind: match.kind,
				tmdbId: match.tmdbId,
			});
}

/** Letterboxd's own slug rules, near enough: accents and apostrophes dropped. */
function filmSlug(title: string): string {
	return title
		.normalize("NFD")
		.replace(/[\u0300-\u036f'’.]/g, "")
		.toLowerCase()
		.replace(/&/g, "and")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
}

/** `dune-2021` names a year only to tell films apart; `1917` is a title. */
export function letterboxdSlugQueries(
	slug: string,
): Array<{ titleSlug: string; year: string | null }> {
	const dated = /^(.+)-((?:18|19|20)\d{2})$/.exec(slug);
	const whole = { titleSlug: slug, year: null };
	if (!dated?.[1] || !dated[2]) return [whole];
	return [{ titleSlug: dated[1], year: dated[2] }, whole];
}

/** Only an exact name match counts: a wrong film is worse than no suggestion. */
export function pickLetterboxdFilm(
	rows: readonly FilmSearchRow[],
	query: { titleSlug: string; year: string | null },
): PastedLinkMatch | null {
	const row = rows.find((candidate) => {
		const year = candidate.release_date?.slice(0, 4) ?? null;
		if (query.year && year !== query.year) return false;
		return [candidate.title, candidate.original_title].some(
			(title) => title != null && filmSlug(title) === query.titleSlug,
		);
	});
	if (!row) return null;
	return {
		kind: "movie",
		tmdbId: row.id,
		label: row.title,
		imageUrl: row.poster_url,
		year: row.release_date?.slice(0, 4) || null,
	};
}

async function matchLetterboxdFilm(
	slug: string,
	signal: AbortSignal,
): Promise<PastedLinkMatch | null> {
	for (const query of letterboxdSlugQueries(slug)) {
		const res = await fetchMoviesSearch(query.titleSlug.replace(/-/g, " "), {
			signal,
		});
		const rows =
			(res.data as { results?: FilmSearchRow[] } | null)?.results ?? [];
		const match = pickLetterboxdFilm(rows, query);
		if (match) return match;
	}
	return null;
}

/** Looks a recognised link up in the catalogue. The address itself is never sent. */
export async function fetchPastedLinkMatch(
	target: CatalogueLinkTarget,
	signal: AbortSignal,
): Promise<PastedLinkMatch | null> {
	if (target.source === "letterboxd") {
		return matchLetterboxdFilm(target.slug, signal);
	}
	const url = new URL("/api/link-match", stillApiOrigin());
	if (target.source === "imdb") {
		url.searchParams.set("imdbId", target.imdbId);
	} else {
		url.searchParams.set("kind", target.kind);
		url.searchParams.set("tmdbId", String(target.tmdbId));
	}
	const res = await fetch(url, { credentials: "include", signal });
	if (!res.ok) return null;
	const data = (await res.json()) as { match?: PastedLinkMatch | null };
	return data.match ?? null;
}
