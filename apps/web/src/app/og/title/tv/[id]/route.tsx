import { ImageResponse } from "next/og";

import { fetchOgTvBackdropUrl } from "@/lib/og/fetch-og-backdrops";
import {
	OgBackdropCard,
	OgDefaultCard,
	ogPublicCacheOptions,
} from "@/lib/og/og-satori-layout";

/** TV detail share card — backdrop + corner Sense mark. */
export async function GET(
	_request: Request,
	context: { params: Promise<{ id: string }> },
) {
	const { id } = await context.params;
	const backdropUrl = await fetchOgTvBackdropUrl(id);

	if (backdropUrl) {
		return new ImageResponse(
			<OgBackdropCard backdropUrl={backdropUrl} variant="title" />,
			ogPublicCacheOptions(86_400),
		);
	}

	return new ImageResponse(<OgDefaultCard />, ogPublicCacheOptions(86_400));
}
