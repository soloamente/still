import {
	album,
	albumTrack,
	type ContentVisibility,
	db,
	type MusicLogFormat,
	type MusicLogStatus,
	musicLog,
	musicSaved,
	profile,
	song,
	user,
} from "@still/db";
import {
	and,
	avg,
	count,
	desc,
	eq,
	inArray,
	isNotNull,
	sql,
} from "drizzle-orm";
import { contentVisibilityWhere } from "../content-visibility";
import { makeId } from "../cuid";
import { communityAuthorWhere } from "../leaderboard-profile-eligibility";
import { readAlbumsInLibrary } from "./music-synced-favorites";

export type MusicTarget = { albumId: string } | { songId: string };

/** Left out means unchanged; a new log fills in the defaults. */
export type MusicLogPatch = {
	status?: MusicLogStatus;
	format?: MusicLogFormat | null;
	rating?: number | null;
	liked?: boolean;
	note?: string | null;
	visibility?: ContentVisibility;
	listenedAt?: Date;
};

export type MusicLogView = {
	id: string;
	status: MusicLogStatus | null;
	format: MusicLogFormat | null;
	rating: number | null;
	liked: boolean;
	note: string | null;
	visibility: ContentVisibility;
	listenedAt: Date;
};

const LOG_VIEW = {
	id: musicLog.id,
	status: musicLog.status,
	format: musicLog.format,
	rating: musicLog.rating,
	liked: musicLog.liked,
	note: musicLog.note,
	visibility: musicLog.visibility,
	listenedAt: musicLog.listenedAt,
};

function targetWhere(target: MusicTarget) {
	return "albumId" in target
		? eq(musicLog.albumMbid, target.albumId)
		: eq(musicLog.songMbid, target.songId);
}

export async function readDefaultVisibility(
	userId: string,
): Promise<ContentVisibility> {
	const [row] = await db
		.select({ visibility: profile.defaultVisibility })
		.from(profile)
		.where(eq(profile.userId, userId))
		.limit(1);
	return row?.visibility ?? "public";
}

export async function readMusicLog(
	userId: string,
	target: MusicTarget,
): Promise<MusicLogView | null> {
	const [row] = await db
		.select(LOG_VIEW)
		.from(musicLog)
		.where(and(eq(musicLog.userId, userId), targetWhere(target)))
		.limit(1);
	return row ?? null;
}

/** One log per person per album or song: writing again edits it. */
export async function saveMusicLog(
	userId: string,
	target: MusicTarget,
	patch: MusicLogPatch,
	newLogVisibility: ContentVisibility,
): Promise<MusicLogView> {
	const isAlbum = "albumId" in target;
	const changes = {
		...patch,
		...(isAlbum ? {} : { status: undefined }),
		updatedAt: new Date(),
	};
	const [row] = await db
		.insert(musicLog)
		.values({
			id: makeId(),
			userId,
			albumMbid: isAlbum ? target.albumId : null,
			songMbid: isAlbum ? null : target.songId,
			status: isAlbum ? (patch.status ?? "listened") : null,
			format: patch.format ?? null,
			rating: patch.rating ?? null,
			liked: patch.liked ?? false,
			note: patch.note ?? null,
			visibility: patch.visibility ?? newLogVisibility,
			listenedAt: patch.listenedAt ?? new Date(),
		})
		.onConflictDoUpdate({
			target: [
				musicLog.userId,
				isAlbum ? musicLog.albumMbid : musicLog.songMbid,
			],
			targetWhere: isAlbum
				? sql`${musicLog.albumMbid} IS NOT NULL`
				: sql`${musicLog.songMbid} IS NOT NULL`,
			set: changes,
		})
		.returning(LOG_VIEW);
	if (!row) throw new Error("music log was not saved");
	if (isAlbum) await removeSavedAlbum(userId, target.albumId);
	return row;
}

export async function deleteMusicLog(
	userId: string,
	id: string,
): Promise<boolean> {
	const removed = await db
		.delete(musicLog)
		.where(and(eq(musicLog.userId, userId), eq(musicLog.id, id)))
		.returning({ id: musicLog.id });
	return removed.length > 0;
}

export async function addSavedAlbum(userId: string, albumId: string) {
	await db
		.insert(musicSaved)
		.values({ userId, albumMbid: albumId })
		.onConflictDoNothing();
}

export async function removeSavedAlbum(userId: string, albumId: string) {
	await db
		.delete(musicSaved)
		.where(
			and(eq(musicSaved.userId, userId), eq(musicSaved.albumMbid, albumId)),
		);
}

export async function isAlbumSaved(userId: string, albumId: string) {
	const rows = await db
		.select({ id: musicSaved.albumMbid })
		.from(musicSaved)
		.where(
			and(eq(musicSaved.userId, userId), eq(musicSaved.albumMbid, albumId)),
		)
		.limit(1);
	return rows.length > 0;
}

const ALBUM_REF = {
	id: album.mbid,
	title: album.title,
	artistName: album.artistName,
	artistId: album.artistMbid,
	coverUrl: album.coverUrl,
	releaseDate: album.releaseDate,
	type: album.primaryType,
	genres: album.genres,
	listenCount: album.listenCount,
};

export async function readSavedAlbums(userId: string) {
	return db
		.select({ ...ALBUM_REF, addedAt: musicSaved.addedAt })
		.from(musicSaved)
		.innerJoin(album, eq(musicSaved.albumMbid, album.mbid))
		.where(eq(musicSaved.userId, userId))
		.orderBy(desc(musicSaved.addedAt));
}

export type MusicDiaryKind = "albums" | "songs" | "all";

export async function readMusicDiary(input: {
	userId: string;
	viewerId: string | null;
	kind: MusicDiaryKind;
	status: MusicLogStatus | null;
	onlyLiked?: boolean;
	offset: number;
	limit: number;
}) {
	const rows = await db
		.select({
			...LOG_VIEW,
			songId: song.mbid,
			songTitle: song.title,
			songArtist: song.artistName,
			album: ALBUM_REF,
		})
		.from(musicLog)
		.leftJoin(song, eq(musicLog.songMbid, song.mbid))
		.leftJoin(
			album,
			sql`${album.mbid} = COALESCE(${musicLog.albumMbid}, ${song.albumMbid})`,
		)
		.where(
			and(
				eq(musicLog.userId, input.userId),
				contentVisibilityWhere(
					input.viewerId,
					musicLog.userId,
					musicLog.visibility,
				),
				input.kind === "albums" ? isNotNull(musicLog.albumMbid) : undefined,
				input.kind === "songs" ? isNotNull(musicLog.songMbid) : undefined,
				input.status ? eq(musicLog.status, input.status) : undefined,
				input.onlyLiked ? eq(musicLog.liked, true) : undefined,
			),
		)
		.orderBy(
			desc(musicLog.listenedAt),
			desc(musicLog.createdAt),
			desc(musicLog.id),
		)
		.limit(input.limit + 1)
		.offset(input.offset);
	const entries = rows
		.slice(0, input.limit)
		.map(({ songId, songTitle, songArtist, ...rest }) => ({
			...rest,
			song: songId
				? { id: songId, title: songTitle ?? "", artistName: songArtist ?? "" }
				: null,
		}));
	return {
		entries,
		hasMore: rows.length > input.limit,
		nextOffset: input.offset + input.limit,
	};
}

/** The viewer's own scores and hearts on an album's songs. */
export async function readTrackLogs(userId: string, albumId: string) {
	return db
		.selectDistinctOn([musicLog.songMbid], {
			songId: song.mbid,
			logId: musicLog.id,
			rating: musicLog.rating,
			liked: musicLog.liked,
		})
		.from(musicLog)
		.innerJoin(song, eq(musicLog.songMbid, song.mbid))
		.innerJoin(albumTrack, eq(albumTrack.songMbid, song.mbid))
		.where(and(eq(musicLog.userId, userId), eq(albumTrack.albumMbid, albumId)));
}

/** The person's logs of these songs, whatever album they are on. */
export async function readSongLogs(userId: string, songIds: string[]) {
	if (songIds.length === 0) return [];
	const rows = await db
		.select({
			songId: musicLog.songMbid,
			logId: musicLog.id,
			rating: musicLog.rating,
			liked: musicLog.liked,
		})
		.from(musicLog)
		.where(
			and(eq(musicLog.userId, userId), inArray(musicLog.songMbid, songIds)),
		);
	return rows.flatMap(({ songId, ...log }) =>
		songId ? [{ songId, ...log }] : [],
	);
}

export async function readAlbumStates(userId: string, albumIds: string[]) {
	if (albumIds.length === 0) return { logged: [], saved: [], library: [] };
	const [logged, saved, library] = await Promise.all([
		db
			.select({
				id: musicLog.albumMbid,
				rating: musicLog.rating,
				status: musicLog.status,
			})
			.from(musicLog)
			.where(
				and(eq(musicLog.userId, userId), inArray(musicLog.albumMbid, albumIds)),
			),
		db
			.select({ id: musicSaved.albumMbid })
			.from(musicSaved)
			.where(
				and(
					eq(musicSaved.userId, userId),
					inArray(musicSaved.albumMbid, albumIds),
				),
			),
		db
			.select({
				id: album.mbid,
				title: album.title,
				artistName: album.artistName,
			})
			.from(album)
			.where(inArray(album.mbid, albumIds))
			.then((albums) => readAlbumsInLibrary(userId, albums)),
	]);
	return { logged, saved: saved.map((row) => row.id), library };
}

/** Public logs only, so the score never gives away a private one. */
export async function readMusicCommunity(target: MusicTarget) {
	const [row] = await db
		.select({
			averageRating: avg(musicLog.rating),
			ratingsCount: count(musicLog.rating),
			listenersCount: count(),
		})
		.from(musicLog)
		.innerJoin(profile, eq(profile.userId, musicLog.userId))
		.innerJoin(user, eq(user.id, musicLog.userId))
		.where(
			and(
				targetWhere(target),
				eq(musicLog.visibility, "public"),
				communityAuthorWhere(null),
			),
		);
	const average = Number(row?.averageRating);
	return {
		averageRating:
			row?.averageRating != null && Number.isFinite(average)
				? average / 10
				: null,
		ratingsCount: Number(row?.ratingsCount ?? 0),
		listenersCount: Number(row?.listenersCount ?? 0),
	};
}

export async function readMusicNotes(
	target: MusicTarget,
	viewerId: string | null,
	{ offset, limit }: { offset: number; limit: number },
) {
	const rows = await db
		.select({
			...LOG_VIEW,
			handle: profile.handle,
			displayName: profile.displayName,
			userId: profile.userId,
		})
		.from(musicLog)
		.innerJoin(profile, eq(profile.userId, musicLog.userId))
		.innerJoin(user, eq(user.id, musicLog.userId))
		.where(
			and(
				targetWhere(target),
				isNotNull(musicLog.note),
				contentVisibilityWhere(viewerId, musicLog.userId, musicLog.visibility),
				communityAuthorWhere(viewerId),
			),
		)
		.orderBy(desc(musicLog.updatedAt), desc(musicLog.id))
		.limit(limit + 1)
		.offset(offset);
	return {
		notes: rows
			.slice(0, limit)
			.map(({ userId, ...note }) => ({ ...note, isOwn: userId === viewerId })),
		hasMore: rows.length > limit,
		nextOffset: offset + limit,
	};
}
