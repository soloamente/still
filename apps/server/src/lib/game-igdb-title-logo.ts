/**
 * Game title logo from IGDB artworks, shown over the detail hero like the TMDb
 * logo on film and TV pages. IGDB tags artworks with an `artwork_type`
 * (`/v4/artwork_types`); the logo types are transparent wordmarks.
 */

/** IGDB `artwork_types` ids for logos, best first for the dark hero. */
const IGDB_LOGO_ARTWORK_TYPES = [
	5, // Game logo (white)
	7, // Game logo (color)
	13, // Historical logo
] as const;
// 6 = Game logo (black) — skipped: it disappears on the dark hero.

export type IgdbArtworkRow = {
	image_id?: string | null;
	artwork_type?: number | null;
};

/** Artwork fields to request with a game (`artworks.*`). */
export const IGDB_TITLE_LOGO_FIELDS = "artworks.image_id,artworks.artwork_type";

const IGDB_IMAGE_ID_PATTERN = /^[a-z0-9]+$/;

/** Best logo `image_id` among a game's artworks, or null. */
export function pickIgdbTitleLogoImageId(
	artworks: readonly IgdbArtworkRow[] | null | undefined,
): string | null {
	if (!artworks?.length) return null;
	for (const type of IGDB_LOGO_ARTWORK_TYPES) {
		const match = artworks.find(
			(art) =>
				art.artwork_type === type &&
				typeof art.image_id === "string" &&
				IGDB_IMAGE_ID_PATTERN.test(art.image_id),
		);
		if (match?.image_id) return match.image_id;
	}
	return null;
}

/**
 * PNG keeps the logo's transparency; `t_1080p` fits it in 1920×1080, plenty
 * for the ~34rem lockup on retina screens.
 */
export function igdbTitleLogoUrl(imageId: string): string {
	return `https://images.igdb.com/igdb/image/upload/t_1080p/${imageId}.png`;
}

export function pickIgdbTitleLogoUrl(
	artworks: readonly IgdbArtworkRow[] | null | undefined,
): string | null {
	const imageId = pickIgdbTitleLogoImageId(artworks);
	return imageId ? igdbTitleLogoUrl(imageId) : null;
}
