import { ImageResponse } from "next/og";

import { fetchOgHomeBackdropUrl } from "@/lib/og/fetch-og-backdrops";
import {
	OgBackdropCard,
	OgDefaultCard,
	ogPublicCacheOptions,
} from "@/lib/og/og-satori-layout";

/** Home + landing OG — popular #1 backdrop with Sense wordmark. */
export async function GET() {
	const backdropUrl = await fetchOgHomeBackdropUrl();

	if (backdropUrl) {
		return new ImageResponse(
			<OgBackdropCard backdropUrl={backdropUrl} variant="home" />,
			ogPublicCacheOptions(3600),
		);
	}

	return new ImageResponse(<OgDefaultCard />, ogPublicCacheOptions(3600));
}
