import { db, profile } from "@still/db";
import { eq } from "drizzle-orm";

import { patronMeetsAdultAgeGate } from "../adult-content-age-gate";
import { profileBirthDateToIso } from "../profile-birth-date";
import type { ArtistCatalogue } from "./music-artist-catalogue";
import { isSameSong } from "./music-names";
import type { AlbumPreviews, ItunesRow } from "./music-previews";

/**
 * Everyone can find explicit songs, but only people of 18 or more can play them.
 * The clip's address is left out for the rest, so the rule doesn't rest on the page.
 */
export type ExplicitAccess = "allowed" | "sign-in" | "birth-date" | "under-18";

/**
 * Apple's search often only has the "cleaned" copy, which exists because the song
 * itself is explicit.
 */
export const isExplicitRow = (
	row: Pick<ItunesRow, "trackExplicitness">,
): boolean =>
	row.trackExplicitness === "explicit" || row.trackExplicitness === "cleaned";

export function explicitAccessOf(
	userId: string | null | undefined,
	birthDateIso: string | null | undefined,
	now = new Date(),
): ExplicitAccess {
	if (!userId) return "sign-in";
	if (!birthDateIso) return "birth-date";
	return patronMeetsAdultAgeGate(birthDateIso, now) ? "allowed" : "under-18";
}

export async function readExplicitAccess(
	userId: string | null | undefined,
): Promise<ExplicitAccess> {
	if (!userId) return "sign-in";
	const [row] = await db
		.select({ birthDate: profile.birthDate })
		.from(profile)
		.where(eq(profile.userId, userId))
		.limit(1);
	return explicitAccessOf(userId, profileBirthDateToIso(row?.birthDate));
}

export function gateClips(previews: AlbumPreviews, access: ExplicitAccess) {
	return {
		...previews,
		explicitAccess: access,
		songs: previews.songs.map((song) => ({
			...song,
			previewUrl:
				song.isExplicit && access !== "allowed" ? null : song.previewUrl,
		})),
	};
}

export function gateVideos(catalogue: ArtistCatalogue, access: ExplicitAccess) {
	return {
		...catalogue,
		explicitAccess: access,
		videos: catalogue.videos.map((video) => ({
			...video,
			clipUrl: video.isExplicit && access !== "allowed" ? null : video.clipUrl,
		})),
	};
}

/** For songs from a source that doesn't say, like ListenBrainz. */
export function markExplicit<T extends { title: string; artistName: string }>(
	songs: readonly T[],
	rows: readonly ItunesRow[],
): (T & { isExplicit: boolean })[] {
	const explicit = rows.filter(isExplicitRow).map((row) => ({
		title: row.trackName ?? "",
		artistName: row.artistName ?? "",
	}));
	return songs.map((song) => ({
		...song,
		isExplicit: explicit.some((row) => isSameSong(song, row)),
	}));
}
