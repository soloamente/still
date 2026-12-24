import { fetchOgGameCard } from "@/lib/og/fetch-og-listing";
import { renderOgListingCard } from "@/lib/og/og-listing-response";

/** Game detail share card — title + IGDB cover. */
export async function GET(
	_request: Request,
	context: { params: Promise<{ id: string }> },
) {
	const { id } = await context.params;
	return renderOgListingCard(await fetchOgGameCard(id));
}
