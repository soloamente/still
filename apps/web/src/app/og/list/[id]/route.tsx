import { ImageResponse } from "next/og";

import { fetchOgListCoverUrl } from "@/lib/og/fetch-og-list-cover";
import {
	OgBackdropCard,
	OgDefaultCard,
	ogPublicCacheOptions,
} from "@/lib/og/og-satori-layout";

/** Public list share card — cover art + corner Sense mark. */
export async function GET(
	_request: Request,
	context: { params: Promise<{ id: string }> },
) {
	const { id } = await context.params;
	const coverUrl = await fetchOgListCoverUrl(id);

	if (coverUrl) {
		return new ImageResponse(
			<OgBackdropCard backdropUrl={coverUrl} variant="title" />,
			ogPublicCacheOptions(86_400),
		);
	}

	return new ImageResponse(<OgDefaultCard />, ogPublicCacheOptions(86_400));
}
