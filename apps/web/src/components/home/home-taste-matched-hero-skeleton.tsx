import { SuggestionCardsSkeleton } from "@/components/home/suggestion-cards-skeleton";

export function HomeTasteMatchedHeroSkeleton({
	media = "movie",
}: {
	media?: "movie" | "tv";
}) {
	return (
		<SuggestionCardsSkeleton
			label={`Loading ${media === "tv" ? "shows" : "films"} matched to your taste`}
		/>
	);
}
