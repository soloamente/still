import { igdbHeroArtUrl, igdbPosterDisplayUrl } from "@/lib/igdb-image-url";
import { tmdbBackdropUrlFromPath } from "@/lib/tmdb-backdrop-url";
import { tmdbPosterUrlFromPath } from "@/lib/tmdb-poster-url";

/** Film, show or game columns as the Community endpoints send them. */
export type CommunityTitleColumns = {
	movie?: CommunityTmdbColumns | null;
	tv?: CommunityTmdbColumns | null;
	game?: CommunityGameColumns | null;
};

type CommunityTmdbColumns = {
	tmdbId: number;
	title: string;
	posterPath: string | null;
	backdropPath?: string | null;
};

type CommunityGameColumns = {
	igdbId: number;
	title: string;
	coverUrl: string | null;
};

/** One film, show or game, ready to draw. */
export type CommunityListing = {
	/** Unique across media: TMDb film and show ids overlap. */
	key: string;
	kind: "movie" | "tv" | "game";
	id: number;
	title: string;
	href: string;
	posterUrl: string | null;
	/** Wide still; games fall back to their cover. */
	stillUrl: string | null;
};

export function toCommunityListing({
	movie,
	tv,
	game,
}: CommunityTitleColumns): CommunityListing | null {
	if (game) {
		return {
			key: `game:${game.igdbId}`,
			kind: "game",
			id: game.igdbId,
			title: game.title,
			href: `/games/${game.igdbId}`,
			posterUrl: game.coverUrl && igdbPosterDisplayUrl(game.coverUrl),
			stillUrl: game.coverUrl && igdbHeroArtUrl(game.coverUrl),
		};
	}
	const row = movie ?? tv;
	if (!row) return null;
	const kind = movie ? "movie" : "tv";
	return {
		key: `${kind}:${row.tmdbId}`,
		kind,
		id: row.tmdbId,
		title: row.title,
		href: kind === "movie" ? `/movies/${row.tmdbId}` : `/tv/${row.tmdbId}`,
		posterUrl: tmdbPosterUrlFromPath(row.posterPath, "w342"),
		stillUrl: tmdbBackdropUrlFromPath(row.backdropPath, "w1280"),
	};
}

/** What an importer writes in the note field, with or without its source link. */
const IMPORT_NOTE = /^Imported from (Letterboxd|Anilist)( \([^)]*\))?$/;

/** The note as the member wrote it, or null when an import filled it in. */
export function memberWrittenNote(
	note: string | null | undefined,
): string | null {
	const text = note?.trim();
	return text && !IMPORT_NOTE.test(text) ? text : null;
}
