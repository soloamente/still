import type { Metadata } from "next";

import { getSiteOrigin } from "@/lib/site-origin";
import { musicCoverUrl } from "./music-cover";

/** Share tags for an album or song: its own cover is the picture. */
export function musicMetadata({
	path,
	title,
	description,
	coverUrl,
	requestHeaders,
}: {
	path: string;
	title: string;
	description: string;
	coverUrl: string | null;
	requestHeaders: Headers;
}): Metadata {
	const cover = musicCoverUrl(coverUrl, 1200);
	const images = cover
		? [
				{
					url: new URL(cover, getSiteOrigin(requestHeaders)).toString(),
					alt: `Cover of ${title}`,
				},
			]
		: undefined;
	return {
		title,
		description,
		alternates: { canonical: path },
		openGraph: { title, description, url: path, type: "website", images },
		twitter: { card: "summary", title, description, images },
	};
}
