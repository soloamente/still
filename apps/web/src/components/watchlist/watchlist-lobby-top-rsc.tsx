import { HomeContinueWatchingRail } from "@/components/home/home-continue-watching-rail";
import { SuggestionBleed } from "@/components/home/suggestion-bleed";
import { WatchlistTonightHeroRsc } from "@/components/watchlist/watchlist-tonight-hero-rsc";
import { WatchlistTonightHeroSkeleton } from "@/components/watchlist/watchlist-tonight-hero-skeleton";
import { fetchTvWatchMeServerResult } from "@/lib/fetch-tv-watch-me-server";

/**
 * Hero + continue band — one RSC boundary so both reads run in parallel without
 * blocking the sort chips or poster grid.
 */
export async function WatchlistLobbyTopRsc() {
	const [hero, tvWatch] = await Promise.all([
		WatchlistTonightHeroRsc(),
		fetchTvWatchMeServerResult(undefined, {
			status: "watching,rewatching",
			limit: 12,
		}),
	]);

	const showContinue = !tvWatch.failed && tvWatch.bundles.length > 0;

	return (
		<div className="flex min-w-0 flex-col gap-3 pb-1">
			{hero}
			{showContinue ? (
				// Above the colour that runs down behind the cards.
				<div className="relative z-10 min-w-0">
					<HomeContinueWatchingRail
						items={tvWatch.bundles}
						heading="Or continue watching"
						episodeCaption="code"
						titleLines={1}
					/>
				</div>
			) : null}
		</div>
	);
}

/**
 * `/saved` Watchlist top, stacked like `/home`: the row of wide cards, then
 * Continue watching straight on the page, above the catalogue card.
 */
export async function WatchlistLobbyTopCardsRsc() {
	const [hero, tvWatch] = await Promise.all([
		WatchlistTonightHeroRsc(),
		fetchTvWatchMeServerResult(undefined, {
			status: "watching,rewatching",
			limit: 12,
		}),
	]);

	const showContinue = !tvWatch.failed && tvWatch.bundles.length > 0;

	return (
		<>
			<SuggestionBleed>{hero}</SuggestionBleed>
			{showContinue ? (
				<div className="relative z-10 py-3">
					<HomeContinueWatchingRail
						items={tvWatch.bundles}
						bleed
						titleLines={1}
					/>
				</div>
			) : null}
		</>
	);
}

/** Card-row placeholder while {@link WatchlistLobbyTopCardsRsc} streams. */
export function WatchlistLobbyTopCardsFallback() {
	return (
		<SuggestionBleed>
			<WatchlistTonightHeroSkeleton />
		</SuggestionBleed>
	);
}
