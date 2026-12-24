import { SuggestionCardsSkeleton } from "@/components/home/suggestion-cards-skeleton";

/** Holds the row's place while tonight's picks load. */
export function WatchlistTonightHeroSkeleton() {
	return (
		<SuggestionCardsSkeleton label="Loading tonight’s pick from your watchlist" />
	);
}
