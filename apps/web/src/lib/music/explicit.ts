import type { AlbumPreviews, ExplicitAccess } from "./music-types";

/** Null means the server couldn't be asked, so nothing explicit plays. */
type Access = ExplicitAccess | null;

/** The server left this song's clip out: it is explicit, and the person isn't 18 or older. */
export function isSongBlocked(
	previews: Pick<AlbumPreviews, "songs" | "explicitAccess">,
	songId: string,
): boolean {
	return (
		previews.explicitAccess !== "allowed" &&
		previews.songs.some((song) => song.songId === songId && song.isExplicit)
	);
}

/** Cider plays whole songs by itself, so the ones to leave out are left out here. */
export const playableInCider = <T extends { isExplicit?: boolean }>(
	songs: readonly T[],
	access: Access,
): T[] => songs.filter((song) => access === "allowed" || !song.isExplicit);

/** Why it doesn't play, and the way on where there is one. */
export function explicitNotice(
	what: "song" | "album" | "video",
	access: Exclude<ExplicitAccess, "allowed">,
): { text: string; action?: { label: string; href?: string } } {
	if (access === "sign-in") {
		return {
			text: `This ${what} is explicit. Sign in to play it if you’re 18 or older.`,
			action: { label: "Sign in" },
		};
	}
	if (access === "birth-date") {
		return {
			text: `This ${what} is explicit. Add your date of birth to play it.`,
			action: { label: "Add date of birth", href: "/me/settings/profile" },
		};
	}
	return {
		text: `This ${what} is explicit. You must be 18 or older to play it.`,
	};
}
