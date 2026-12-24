import { WatchlistTonightHero } from "@/components/watchlist/watchlist-tonight-hero";
import { authServer } from "@/lib/auth-server";
import { formatDayKey, pickDailySpotlight } from "@/lib/daily-pick";
import { fetchWatchlistTonightHeroServer } from "@/lib/fetch-watchlist-tonight-hero-server";
import { readTodayTimeZone } from "@/lib/today-on-sense-reads";

/** Tonight's picks, with today's already worked out so the right card is centred at once. */
export async function WatchlistTonightHeroRsc() {
	const [initial, session, timeZone] = await Promise.all([
		fetchWatchlistTonightHeroServer(),
		authServer(),
		readTodayTimeZone(),
	]);
	const viewerUserId = session?.user.id ?? "";
	const initialPickId = pickDailySpotlight({
		rankedIds: initial.pool.map((pick) => pick.tmdbId),
		dayKey: formatDayKey(timeZone),
		userId: viewerUserId,
		surface: "watchlist",
		skippedIds: [],
		pinnedId: null,
	});
	return (
		<WatchlistTonightHero
			initial={initial}
			viewerUserId={viewerUserId}
			initialPickId={initialPickId}
		/>
	);
}
