import {
	db,
	type MusicProvider,
	musicLibrarySong,
	musicLog,
	song,
} from "@still/db";
import { and, asc, count, eq, inArray, like, not, sql } from "drizzle-orm";
import { forgetSyncedLibrary } from "./music-library-cache";

export type LibrarySongInput = {
	externalId: string;
	title: string;
	artistName: string;
	albumTitle: string | null;
	coverUrl: string | null;
	url: string | null;
	/** Undefined when the service couldn't say: what is stored stays. */
	isFavorite?: boolean;
};

const INSERT_CHUNK = 500;
/** Ids Sense makes for a favorite that isn't in the synced library yet. */
const FAVORITE_PREFIX = "favorite:";

export function favoriteId(target: { title: string; artistName: string }) {
	return `${FAVORITE_PREFIX}${target.title}|${target.artistName}`.toLowerCase();
}

/** A favorite made here, not a song the person has in that library. */
export const isMadeInSense = (externalId: string): boolean =>
	externalId.startsWith(FAVORITE_PREFIX);

const ownedBy = (userId: string, provider: MusicProvider) =>
	and(
		eq(musicLibrarySong.userId, userId),
		eq(musicLibrarySong.provider, provider),
	);

function upsert(
	rows: (typeof musicLibrarySong.$inferInsert)[],
	keepFavorite: boolean,
) {
	return db
		.insert(musicLibrarySong)
		.values(rows)
		.onConflictDoUpdate({
			target: [
				musicLibrarySong.userId,
				musicLibrarySong.provider,
				musicLibrarySong.externalId,
			],
			set: {
				title: sql`excluded.title`,
				artistName: sql`excluded.artist_name`,
				albumTitle: sql`excluded.album_title`,
				coverUrl: sql`excluded.cover_url`,
				url: sql`excluded.url`,
				position: sql`excluded.position`,
				...(keepFavorite ? {} : { isFavorite: sql`excluded.is_favorite` }),
			},
		});
}

/**
 * One part of a service's songs. A library can be larger than one request may
 * be, so nothing is removed until `finishLibrarySongs` has the whole list.
 */
export async function addLibrarySongs(
	userId: string,
	provider: MusicProvider,
	input: readonly LibrarySongInput[],
	/** Where this part starts in the whole library. */
	from: number,
): Promise<void> {
	const songs = [
		...new Map(input.map((entry) => [entry.externalId, entry])).values(),
	];
	const keepFavorite = songs.some((entry) => entry.isFavorite === undefined);
	for (let start = 0; start < songs.length; start += INSERT_CHUNK) {
		await upsert(
			songs.slice(start, start + INSERT_CHUNK).map((entry, index) => ({
				...entry,
				isFavorite: entry.isFavorite ?? false,
				userId,
				provider,
				position: from + start + index,
			})),
			keepFavorite,
		);
	}
	forgetSyncedLibrary(userId);
}

/** Removes what the library no longer has, once every part is stored. */
export async function finishLibrarySongs(
	userId: string,
	provider: MusicProvider,
	keptIds: readonly string[],
): Promise<void> {
	const kept = new Set(keptIds);
	const stored = await db
		.select({
			externalId: musicLibrarySong.externalId,
			title: musicLibrarySong.title,
			artistName: musicLibrarySong.artistName,
		})
		.from(musicLibrarySong)
		.where(ownedBy(userId, provider));
	// A favorite made in Sense stays until the library itself has that song.
	const covered = new Set(
		stored.filter(({ externalId }) => kept.has(externalId)).map(favoriteId),
	);
	const gone = stored
		.map(({ externalId }) => externalId)
		.filter((id) => (isMadeInSense(id) ? covered.has(id) : !kept.has(id)));
	for (let start = 0; start < gone.length; start += INSERT_CHUNK) {
		await db
			.delete(musicLibrarySong)
			.where(
				and(
					ownedBy(userId, provider),
					inArray(
						musicLibrarySong.externalId,
						gone.slice(start, start + INSERT_CHUNK),
					),
				),
			);
	}
	forgetSyncedLibrary(userId);
}

export async function deleteLibrarySongs(
	userId: string,
	provider: MusicProvider,
) {
	await db.delete(musicLibrarySong).where(ownedBy(userId, provider));
	forgetSyncedLibrary(userId);
}

/** Keeps the synced copy in step after a heart was changed on the service. */
export async function setLibraryFavorite(
	userId: string,
	provider: MusicProvider,
	target: Omit<LibrarySongInput, "externalId" | "isFavorite">,
	isFavorite: boolean,
): Promise<void> {
	const matching = and(
		ownedBy(userId, provider),
		sql`lower(${musicLibrarySong.title}) = lower(${target.title})`,
		sql`lower(${musicLibrarySong.artistName}) = lower(${target.artistName})`,
	);
	if (!isFavorite) {
		await db
			.delete(musicLibrarySong)
			.where(
				and(matching, like(musicLibrarySong.externalId, `${FAVORITE_PREFIX}%`)),
			);
	}
	const updated = await db
		.update(musicLibrarySong)
		.set({ isFavorite })
		.where(matching)
		.returning({ externalId: musicLibrarySong.externalId });
	forgetSyncedLibrary(userId);
	if (updated.length > 0 || !isFavorite) return;
	await upsert(
		[
			{
				...target,
				externalId: favoriteId(target),
				isFavorite,
				userId,
				provider,
				position: 0,
			},
		],
		false,
	);
	forgetSyncedLibrary(userId);
}

/** How many songs each service brought in, for the diary's filter. */
export async function countLibrarySongs(userId: string) {
	return db
		.select({ provider: musicLibrarySong.provider, count: count() })
		.from(musicLibrarySong)
		.where(eq(musicLibrarySong.userId, userId))
		.groupBy(musicLibrarySong.provider);
}

/**
 * Synced songs for the diary, a page at a time. Without a service picked, songs
 * the person logged are left out: the log is already in the list.
 */
export async function readLibrarySongs(input: {
	userId: string;
	provider: MusicProvider | null;
	onlyFavorites: boolean;
	offset: number;
	limit: number;
}) {
	const isLogged = sql`EXISTS (
		SELECT 1 FROM ${musicLog} JOIN ${song} ON ${song.mbid} = ${musicLog.songMbid}
		WHERE ${musicLog.userId} = ${input.userId}
			AND lower(${song.title}) = lower(${musicLibrarySong.title})
			AND lower(${song.artistName}) = lower(${musicLibrarySong.artistName})
			${input.onlyFavorites ? sql`AND ${musicLog.liked}` : sql``}
	)`;
	const rows = await db
		.select({
			provider: musicLibrarySong.provider,
			externalId: musicLibrarySong.externalId,
			title: musicLibrarySong.title,
			artistName: musicLibrarySong.artistName,
			coverUrl: musicLibrarySong.coverUrl,
			url: musicLibrarySong.url,
			isFavorite: musicLibrarySong.isFavorite,
		})
		.from(musicLibrarySong)
		.where(
			and(
				eq(musicLibrarySong.userId, input.userId),
				input.provider
					? eq(musicLibrarySong.provider, input.provider)
					: not(isLogged),
				input.onlyFavorites ? eq(musicLibrarySong.isFavorite, true) : undefined,
			),
		)
		.orderBy(
			asc(musicLibrarySong.provider),
			asc(musicLibrarySong.position),
			asc(musicLibrarySong.externalId),
		)
		.limit(input.limit + 1)
		.offset(input.offset);
	return {
		songs: rows.slice(0, input.limit),
		hasMore: rows.length > input.limit,
		nextOffset: input.offset + input.limit,
	};
}
