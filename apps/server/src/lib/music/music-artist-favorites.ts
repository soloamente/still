import { db, musicArtistFavorite } from "@still/db";
import { and, desc, eq } from "drizzle-orm";
import { loadArtistDetail } from "./music-artist";
import { artistAboutInTime } from "./music-artist-about";

export type ArtistFavoriteState = {
	isFavorite: boolean;
	alertsEnabled: boolean;
};

const NOT_FAVORITE: ArtistFavoriteState = {
	isFavorite: false,
	alertsEnabled: false,
};
const LIST_MAX = 500;

const isRow = (userId: string, artistId: string) =>
	and(
		eq(musicArtistFavorite.userId, userId),
		eq(musicArtistFavorite.artistMbid, artistId),
	);

export async function readArtistFavorite(
	userId: string,
	artistId: string,
): Promise<ArtistFavoriteState> {
	const [row] = await db
		.select({ alertsEnabled: musicArtistFavorite.alertsEnabled })
		.from(musicArtistFavorite)
		.where(isRow(userId, artistId))
		.limit(1);
	return row ? { isFavorite: true, ...row } : NOT_FAVORITE;
}

/** Null when there is no such artist. */
export async function saveArtistFavorite(
	userId: string,
	artistId: string,
	alertsEnabled: boolean,
): Promise<ArtistFavoriteState | null> {
	const updated = await db
		.update(musicArtistFavorite)
		.set({ alertsEnabled })
		.where(isRow(userId, artistId))
		.returning({ id: musicArtistFavorite.artistMbid });
	if (updated.length === 0) {
		const [artist, about] = await Promise.all([
			loadArtistDetail(artistId),
			artistAboutInTime(artistId),
		]);
		if (!artist) return null;
		await db
			.insert(musicArtistFavorite)
			.values({
				userId,
				artistMbid: artistId,
				name: artist.name,
				photoUrl: about?.photo?.url ?? null,
				alertsEnabled,
			})
			.onConflictDoUpdate({
				target: [musicArtistFavorite.userId, musicArtistFavorite.artistMbid],
				set: { alertsEnabled },
			});
	}
	return { isFavorite: true, alertsEnabled };
}

export async function removeArtistFavorite(
	userId: string,
	artistId: string,
): Promise<ArtistFavoriteState> {
	await db.delete(musicArtistFavorite).where(isRow(userId, artistId));
	return NOT_FAVORITE;
}

export async function listArtistFavorites(userId: string) {
	return db
		.select({
			id: musicArtistFavorite.artistMbid,
			name: musicArtistFavorite.name,
			photoUrl: musicArtistFavorite.photoUrl,
			alertsEnabled: musicArtistFavorite.alertsEnabled,
		})
		.from(musicArtistFavorite)
		.where(eq(musicArtistFavorite.userId, userId))
		.orderBy(desc(musicArtistFavorite.createdAt))
		.limit(LIST_MAX);
}
