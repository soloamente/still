import { isoDateText } from "@/lib/iso-date-text";

export type TmdbVideo = {
	key?: string;
	name?: string;
	site?: string;
	type?: string;
	official?: boolean;
	published_at?: string | Date;
};

export type ListingVideoTab = "trailers" | "clips" | "extras";

export type ListingVideo = { key: string; name: string };

export type ListingVideos = Record<ListingVideoTab, ListingVideo[]>;

const TAB_BY_TYPE: Record<string, ListingVideoTab> = {
	Trailer: "trailers",
	Teaser: "trailers",
	Clip: "clips",
	Featurette: "extras",
	"Behind the Scenes": "extras",
	Bloopers: "extras",
};

/** Full trailers before teasers, the studio's uploads before anyone else's, then newest. */
function videoRank(video: TmdbVideo): number {
	return (video.type === "Teaser" ? 2 : 0) + (video.official ? 0 : 1);
}

/** YouTube videos by kind. Other hosts are left out: they have no poster to show. */
export function groupListingVideos(
	videos: readonly TmdbVideo[] | null | undefined,
): ListingVideos {
	const sorted = (videos ?? []).toSorted(
		(a, b) =>
			videoRank(a) - videoRank(b) ||
			isoDateText(b.published_at).localeCompare(isoDateText(a.published_at)),
	);
	const groups: ListingVideos = { trailers: [], clips: [], extras: [] };
	const seen = new Set<string>();
	for (const video of sorted) {
		const tab = TAB_BY_TYPE[video.type ?? ""];
		const key = video.key ?? "";
		if (!tab || video.site !== "YouTube" || !/^[\w-]{6,20}$/.test(key))
			continue;
		if (seen.has(key)) continue;
		seen.add(key);
		groups[tab].push({ key, name: video.name?.trim() || "Video" });
	}
	return groups;
}

export function hasListingVideos(videos: ListingVideos): boolean {
	return Object.values(videos).some((group) => group.length > 0);
}
