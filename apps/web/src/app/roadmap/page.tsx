import type { Metadata } from "next";
import { headers } from "next/headers";

import { RoadmapPage } from "@/components/roadmap/roadmap-page";
import { APP_NAME } from "@/lib/app-brand";
import { shareImageMetadataFields } from "@/lib/link-previews/share-image";
import { OG_DEFAULT_PATH } from "@/lib/og/og-image-metadata";
import { getSiteOrigin } from "@/lib/site-origin";

const TITLE = "Roadmap";
const DESCRIPTION = `See what's coming to ${APP_NAME}, vote for the features you want most and suggest your own.`;

export async function generateMetadata(): Promise<Metadata> {
	const origin = getSiteOrigin(await headers());
	const share = shareImageMetadataFields("/roadmap", {
		url: OG_DEFAULT_PATH,
		alt: APP_NAME,
	});
	const title = `${TITLE} · ${APP_NAME}`;
	return {
		title: TITLE,
		description: DESCRIPTION,
		// Views and open features share one address for search engines.
		alternates: { canonical: `${origin}/roadmap` },
		robots: { index: true, follow: true },
		openGraph: {
			...share.openGraph,
			title,
			description: DESCRIPTION,
			url: `${origin}/roadmap`,
			type: "website",
		},
		twitter: { ...share.twitter, title, description: DESCRIPTION },
	};
}

export default function RoadmapRoutePage() {
	return <RoadmapPage />;
}
