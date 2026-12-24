import { fetchOgTvCard } from "@/lib/og/fetch-og-listing";
import { renderOgListingCard } from "@/lib/og/og-listing-response";

/** Series detail share card — title + TMDb poster. */
export async function GET(
	_request: Request,
	context: { params: Promise<{ id: string }> },
) {
	const { id } = await context.params;
	return renderOgListingCard(await fetchOgTvCard(id));
}
