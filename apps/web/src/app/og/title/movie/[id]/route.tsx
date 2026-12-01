import { ImageResponse } from "next/og";

import { fetchOgMovieBackdropUrl } from "@/lib/og/fetch-og-backdrops";
import {
	OgBackdropCard,
	OgDefaultCard,
	ogPublicCacheOptions,
} from "@/lib/og/og-satori-layout";

/** Film detail share card — backdrop + corner Sense mark. */
export async function GET(
	_request: Request,
	context: { params: Promise<{ id: string }> },
) {
	const { id } = await context.params;
	const backdropUrl = await fetchOgMovieBackdropUrl(id);

	if (backdropUrl) {
		return new ImageResponse(
			<OgBackdropCard backdropUrl={backdropUrl} variant="title" />,
			ogPublicCacheOptions(86_400),
		);
	}

	return new ImageResponse(<OgDefaultCard />, ogPublicCacheOptions(86_400));
}
