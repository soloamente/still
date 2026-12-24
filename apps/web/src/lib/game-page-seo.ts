import type { GameDetailPayload } from "@/app/(app)/games/games-detail-view";

const DESCRIPTION_MAX = 160;

/** Search description: the summary cut at a word, or a plain line without one. */
export function gameMetaDescription(game: GameDetailPayload): string {
	const summary = game.about.summary?.replace(/\s+/g, " ").trim();
	if (!summary) {
		return `Reviews, prices and where to play ${game.title} on Sense.`;
	}
	if (summary.length <= DESCRIPTION_MAX) return summary;
	const cut = summary.slice(0, DESCRIPTION_MAX - 1);
	return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,;:.]+$/, "")}…`;
}

function organization(name: string | null) {
	return name ? { "@type": "Organization", name } : undefined;
}

/** schema.org VideoGame for search engines. Empty fields drop out of the JSON. */
export function buildGameJsonLd(game: GameDetailPayload, origin: string) {
	const { averageRating, ratingsCount } = game.community;
	return {
		"@context": "https://schema.org",
		"@type": "VideoGame",
		name: game.title,
		url: `${origin}/games/${game.igdbId}`,
		description: game.about.summary ?? undefined,
		image: game.coverUrl ?? undefined,
		datePublished: game.about.releaseDate?.slice(0, 10),
		genre: game.about.genres?.length ? game.about.genres : undefined,
		gamePlatform: game.about.platformLogos?.map((entry) => entry.name),
		author: organization(game.about.developer),
		publisher: organization(game.about.publisher),
		aggregateRating:
			averageRating != null && ratingsCount > 0
				? {
						"@type": "AggregateRating",
						ratingValue: averageRating,
						ratingCount: ratingsCount,
						bestRating: 10,
						worstRating: 0,
					}
				: undefined,
	};
}

/** `<` escaped so a summary can't close the script tag. */
export function serializeJsonLd(value: unknown): string {
	return JSON.stringify(value).replace(/</g, "\\u003c");
}
