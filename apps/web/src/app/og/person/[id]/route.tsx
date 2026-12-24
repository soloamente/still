import { fetchOgPersonCard } from "@/lib/og/fetch-og-listing";
import { renderOgListingCard } from "@/lib/og/og-listing-response";

/** Cast/crew share card — name, best-known role and TMDb portrait. */
export async function GET(
	_request: Request,
	context: { params: Promise<{ id: string }> },
) {
	const { id } = await context.params;
	return renderOgListingCard(await fetchOgPersonCard(id));
}
