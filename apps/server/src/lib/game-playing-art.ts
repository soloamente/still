import { BoundedTtlCache } from "./bounded-ttl-cache";
import type { IgdbPost } from "./game-detail-extras";
import {
	type IgdbArtworkRow,
	pickIgdbTitleLogoUrl,
} from "./game-igdb-title-logo";

/** The wide picture behind a game in the Playing row, and its wordmark. */
export type GamePlayingArt = {
	backdropUrl: string | null;
	logoUrl: string | null;
};

type IgdbArtworkSizeRow = IgdbArtworkRow & {
	width?: number | null;
	height?: number | null;
};

export type IgdbPlayingArtRow = {
	id: number;
	artworks?: IgdbArtworkSizeRow[];
	screenshots?: { image_id?: string | null }[];
};

/**
 * IGDB `artwork_types` that make a good picture, best first. "Key art with
 * logo" (3) is left out: the row draws the logo itself.
 */
const PICTURE_ARTWORK_TYPES = [
	2, // Key art without logo
	1, // Artwork
	15, // Historical artwork
] as const;
const MIN_LANDSCAPE_RATIO = 1.3;
const ART_TTL_MS = 24 * 60 * 60 * 1000;
const IMAGE_ID = /^[a-z0-9]+$/i;

const artMemory = new BoundedTtlCache<GamePlayingArt>(ART_TTL_MS, 5000);

function isLandscape(art: IgdbArtworkSizeRow): boolean {
	if (!art.width || !art.height) return true;
	return art.width / art.height >= MIN_LANDSCAPE_RATIO;
}

export function pickPlayingArt(row: IgdbPlayingArtRow): GamePlayingArt {
	const artworks = row.artworks ?? [];
	const best = PICTURE_ARTWORK_TYPES.flatMap((type) =>
		artworks.filter((art) => art.artwork_type === type && isLandscape(art)),
	)[0];
	const imageId = best?.image_id ?? row.screenshots?.[0]?.image_id;
	return {
		backdropUrl:
			imageId && IMAGE_ID.test(imageId)
				? `https://images.igdb.com/igdb/image/upload/t_720p/${imageId}.jpg`
				: null,
		logoUrl: pickIgdbTitleLogoUrl(artworks),
	};
}

/** Art by IGDB id. Games IGDB couldn't answer for are missing, and asked again next time. */
export async function loadPlayingArt(
	igdbIds: readonly number[],
	igdb: IgdbPost,
): Promise<Map<number, GamePlayingArt>> {
	const found = new Map<number, GamePlayingArt>();
	for (const id of igdbIds) {
		const art = artMemory.get(String(id));
		if (art) found.set(id, art);
	}
	const missing = igdbIds.filter((id) => !found.has(id));
	if (missing.length === 0) return found;
	try {
		const rows = (await igdb(
			"games",
			`fields artworks.image_id,artworks.artwork_type,artworks.width,artworks.height,screenshots.image_id; where id = (${missing.join(",")}); limit ${missing.length};`,
		)) as IgdbPlayingArtRow[] | null;
		for (const row of rows ?? []) {
			const art = pickPlayingArt(row);
			artMemory.set(String(row.id), art);
			found.set(row.id, art);
		}
	} catch (error) {
		// The row still works from covers.
		console.error("[games] playing art", error);
	}
	return found;
}
