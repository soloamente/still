export const TODAY_HERO_MEDIA_KEY = "still:today-hero-media:v1";

export type TodayHeroMedia = "both" | "films" | "shows";

export function readTodayHeroMedia(
	storage: Pick<Storage, "getItem"> | null,
): TodayHeroMedia {
	if (!storage) return "both";
	const raw = storage.getItem(TODAY_HERO_MEDIA_KEY);
	if (raw === "films" || raw === "shows" || raw === "both") return raw;
	return "both";
}

export function writeTodayHeroMedia(
	media: TodayHeroMedia,
	storage: Pick<Storage, "setItem">,
): void {
	storage.setItem(TODAY_HERO_MEDIA_KEY, media);
}
