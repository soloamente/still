import { ListingDetailCircleRow } from "@/components/detail/listing-detail-circle-row";
import type { MovieDetailFollowingRating } from "@/components/movie/movie-detail-following-ratings";
import { serverApi } from "@/lib/server-api";

type FollowingRatingsPayload = {
	entries: MovieDetailFollowingRating[];
	moreCount: number;
};

/** RSC loader for the hero “From your circle” stack (signed-out → empty → hidden). */
export async function ListingDetailCircleAsync({
	listingKind,
	id,
	className,
}: {
	listingKind: "movie" | "tv" | "game";
	id: string;
	className?: string;
}) {
	let payload: FollowingRatingsPayload = { entries: [], moreCount: 0 };
	try {
		const api = await serverApi();
		const res =
			listingKind === "game"
				? await api.api.games({ id })["following-ratings"].get()
				: listingKind === "tv"
					? await api.api.tv({ id })["following-ratings"].get()
					: await api.api.movies({ id })["following-ratings"].get();
		const data = res.data as unknown as FollowingRatingsPayload | null;
		if (data && Array.isArray(data.entries)) payload = data;
	} catch {
		// Circle row is decorative context — a failed fetch just hides it.
	}

	return (
		<ListingDetailCircleRow
			entries={payload.entries}
			moreCount={payload.moreCount}
			className={className}
		/>
	);
}
