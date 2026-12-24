const MBID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const RELEASE_COVER = new RegExp(
	`^https://coverartarchive\\.org/release/(${MBID})/(\\d+)$`,
);
const ALBUM_COVER = new RegExp(
	`^https://coverartarchive\\.org/release-group/(${MBID})/front$`,
);

export type CoverSize = 250 | 500 | 1200;

/** Apple makes any size asked for in the address. */
const APPLE_COVER = /^(https:\/\/[\w-]+\.mzstatic\.com\/.+\/)\d+x\d+bb(\.\w+)$/;

/** Where the browser loads a cover from. Service covers (Spotify, Apple) stay on their own host. */
export function musicCoverUrl(
	coverUrl: string | null | undefined,
	size: CoverSize = 500,
): string | null {
	if (!coverUrl) return null;
	const release = RELEASE_COVER.exec(coverUrl);
	if (release)
		return `/music-cover/release/${release[1]}/${release[2]}-${size}`;
	const album = ALBUM_COVER.exec(coverUrl);
	if (album) return `/music-cover/album/${album[1]}/front-${size}`;
	const apple = APPLE_COVER.exec(coverUrl);
	if (apple) return `${apple[1]}${size}x${size}bb${apple[2]}`;
	return coverUrl.startsWith("https://") ? coverUrl : null;
}

/** The archive address behind a `/music-cover/…` path, or null for anything else. */
export function coverArchiveUrl({
	kind,
	id,
	file,
}: {
	kind: string;
	id: string;
	file: string;
}): string | null {
	if (!new RegExp(`^${MBID}$`).test(id)) return null;
	const match = /^(\d+|front)-(250|500|1200)$/.exec(file);
	if (!match) return null;
	const [, scan, size] = match;
	if (kind === "release" && scan !== "front") {
		return `https://archive.org/download/mbid-${id}/mbid-${id}-${scan}_thumb${size}.jpg`;
	}
	if (kind === "album" && scan === "front") {
		return `https://coverartarchive.org/release-group/${id}/front-${size}`;
	}
	return null;
}
