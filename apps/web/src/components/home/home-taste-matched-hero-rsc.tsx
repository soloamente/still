import {
	type HomeTasteHeroCompletionMode,
	HomeTasteMatchedHero,
} from "@/components/home/home-taste-matched-hero";
import { formatDayKey, pickDailySpotlight } from "@/lib/daily-pick";
import type { TasteMatchedDiscoveryPayload } from "@/lib/taste-matched-discovery";
import {
	fetchTodayPick,
	readTodayPickHint,
	readTodayTimeZone,
	type TodayMedia,
} from "@/lib/today-on-sense-reads";

/**
 * Isolated RSC boundary for the taste hero — keeps slow `/api/taste/for-you` off the
 * critical path so catalogue chips and the poster grid can stream first.
 * Pass `read` when the page shell already started the request.
 */
export async function HomeTasteMatchedHeroRsc({
	completionMode,
	read,
	media = "movie",
	viewerUserId = "",
}: {
	completionMode?: HomeTasteHeroCompletionMode;
	read?: Promise<TasteMatchedDiscoveryPayload | null>;
	media?: TodayMedia;
	/** Lets the server centre today's pick, so the first paint is the final one. */
	viewerUserId?: string;
}) {
	const [tasteMatchedRail, timeZone] = await Promise.all([
		read ?? fetchTodayPick(media),
		readTodayTimeZone(),
	]);
	const dayKey = formatDayKey(timeZone);
	const pinnedId = await readTodayPickHint(media, dayKey);
	// Same pick the browser works out.
	const initialPickId =
		viewerUserId === "" || !tasteMatchedRail
			? null
			: pickDailySpotlight({
					rankedIds: tasteMatchedRail.movies.map((film) => film.tmdbId),
					dayKey,
					userId: viewerUserId,
					surface: media,
					skippedIds: [],
					pinnedId,
				});

	return (
		<HomeTasteMatchedHero
			initial={tasteMatchedRail}
			completionMode={completionMode}
			media={media}
			viewerUserId={viewerUserId}
			initialPickId={initialPickId}
		/>
	);
}
