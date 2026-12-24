import { db, musicArtistFavorite, profile } from "@still/db";
import { and, asc, eq, gt, inArray } from "drizzle-orm";
import {
	deliverNotification,
	isNotificationEnabled,
	readNotificationPrefs,
} from "../notification-delivery";
import { coverUrlFromAlbum, isMbid } from "./music-map";
import { musicBrainz } from "./music-sources";

/** Artists asked about in one MusicBrainz request. */
const ARTISTS_PER_STEP = 25;
const RESULTS_MAX = 100;
/** Albums are often added to MusicBrainz days after they come out. */
const WINDOW_DAYS = 30;
const DAY_MS = 24 * 60 * 60_000;
/** Live albums, compilations and remixes are not news; a mixtape is. */
const NEWS_KINDS = new Set(["Mixtape/Street", "Soundtrack"]);

export type NewRelease = {
	id: string;
	title: string;
	type: "Album" | "EP";
	releaseDate: string;
	artistIds: string[];
};

export type SearchedGroup = {
	id?: string;
	title?: string;
	"first-release-date"?: string;
	"primary-type"?: string;
	"secondary-types"?: string[];
	"artist-credit"?: { artist?: { id?: string } }[];
};

const dayOf = (date: Date) => date.toISOString().slice(0, 10);

const windowStart = (now: Date) =>
	dayOf(new Date(now.getTime() - WINDOW_DAYS * DAY_MS));

/** Albums and EPs that came out in the window, with a full date. */
export function parseNewReleases(
	groups: readonly SearchedGroup[],
	now: Date,
): NewRelease[] {
	const today = dayOf(now);
	const from = windowStart(now);
	return groups.flatMap((group) => {
		const type = group["primary-type"];
		const releaseDate = group["first-release-date"] ?? "";
		if (!isMbid(group.id) || !group.title) return [];
		if (type !== "Album" && type !== "EP") return [];
		if (releaseDate.length !== today.length) return [];
		if (releaseDate < from || releaseDate > today) return [];
		const kinds = group["secondary-types"] ?? [];
		if (!kinds.every((kind) => NEWS_KINDS.has(kind))) return [];
		const artistIds = (group["artist-credit"] ?? []).flatMap(({ artist }) =>
			artist?.id ? [artist.id] : [],
		);
		return [{ id: group.id, title: group.title, type, releaseDate, artistIds }];
	});
}

/** What a person has not heard about, out since they favorited the artist. */
export function releasesToAnnounce(
	favorite: { artistId: string; announced: readonly string[]; createdAt: Date },
	releases: readonly NewRelease[],
): NewRelease[] {
	const since = dayOf(favorite.createdAt);
	return releases.filter(
		({ id, artistIds, releaseDate }) =>
			artistIds.includes(favorite.artistId) &&
			releaseDate > since &&
			!favorite.announced.includes(id),
	);
}

export async function searchReleases(
	artistIds: readonly string[],
	now: Date,
): Promise<NewRelease[]> {
	const found = await musicBrainz<{ "release-groups"?: SearchedGroup[] }>(
		"release-group",
		{
			query: `arid:(${artistIds.join(" OR ")}) AND firstreleasedate:[${windowStart(now)} TO ${dayOf(now)}] AND primarytype:(album OR ep)`,
			limit: String(RESULTS_MAX),
		},
	);
	return parseNewReleases(found?.["release-groups"] ?? [], now);
}

type Follower = {
	userId: string;
	artistId: string;
	name: string;
	announced: string[];
	createdAt: Date;
	preferences: unknown;
};

/** Returns how many notifications went out. */
async function announceTo(
	follower: Follower,
	releases: readonly NewRelease[],
): Promise<number> {
	const news = releasesToAnnounce(follower, releases);
	if (news.length === 0) return 0;
	const prefs = readNotificationPrefs(
		follower.preferences as Record<string, unknown> | null,
	);
	// Turned off still counts as told, so turning it on brings no backlog.
	const isMuted = !isNotificationEnabled(
		prefs,
		"music_artist_release",
		follower.userId,
	);
	const told: string[] = [];
	let sent = 0;
	for (const release of news) {
		const isSent =
			!isMuted &&
			(await deliverNotification({
				userId: follower.userId,
				kind: "music_artist_release",
				title: `New ${release.type === "EP" ? "EP" : "album"} from ${follower.name}`,
				body: release.title,
				prefs,
				payload: {
					href: `/music/albums/${release.id}`,
					albumId: release.id,
					albumTitle: release.title,
					artistId: follower.artistId,
					coverUrl: coverUrlFromAlbum(release.id),
				},
				dedupeKey: `music-release:${release.id}`,
			}));
		if (isSent) sent += 1;
		if (isSent || isMuted) told.push(release.id);
	}
	if (told.length > 0) {
		await db
			.update(musicArtistFavorite)
			.set({ announced: [...follower.announced, ...told] })
			.where(
				and(
					eq(musicArtistFavorite.userId, follower.userId),
					eq(musicArtistFavorite.artistMbid, follower.artistId),
				),
			);
	}
	return sent;
}

/** One page of favorited artists, after `cursor`. Null means that was the last. */
export async function runArtistReleasesStep(
	cursor: string,
	runAt: number,
): Promise<{ cursor: string | null; sent: number }> {
	const artists = await db
		.selectDistinct({ id: musicArtistFavorite.artistMbid })
		.from(musicArtistFavorite)
		.where(
			and(
				eq(musicArtistFavorite.alertsEnabled, true),
				gt(musicArtistFavorite.artistMbid, cursor),
			),
		)
		.orderBy(asc(musicArtistFavorite.artistMbid))
		.limit(ARTISTS_PER_STEP);
	const ids = artists.map(({ id }) => id);
	if (ids.length === 0) return { cursor: null, sent: 0 };

	const releases = await searchReleases(ids, new Date(runAt));
	let sent = 0;
	if (releases.length > 0) {
		const followers = await db
			.select({
				userId: musicArtistFavorite.userId,
				artistId: musicArtistFavorite.artistMbid,
				name: musicArtistFavorite.name,
				announced: musicArtistFavorite.announced,
				createdAt: musicArtistFavorite.createdAt,
				preferences: profile.preferences,
			})
			.from(musicArtistFavorite)
			.innerJoin(profile, eq(profile.userId, musicArtistFavorite.userId))
			.where(
				and(
					eq(musicArtistFavorite.alertsEnabled, true),
					inArray(musicArtistFavorite.artistMbid, ids),
				),
			);
		for (const follower of followers) {
			sent += await announceTo(follower, releases);
		}
	}
	const last = ids.length < ARTISTS_PER_STEP ? null : (ids.at(-1) ?? null);
	return { cursor: last, sent };
}
