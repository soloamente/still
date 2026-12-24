import type { Metadata } from "next";
import { headers } from "next/headers";

import { CompanionPage } from "@/components/companion/companion-page";
import { APP_NAME } from "@/lib/app-brand";
import { COMPANION_PAGE_META } from "@/lib/companion-page-copy";
import { shareImageMetadataFields } from "@/lib/link-previews/share-image";
import { OG_DEFAULT_PATH } from "@/lib/og/og-image-metadata";
import { getSiteOrigin } from "@/lib/site-origin";

export async function generateMetadata(): Promise<Metadata> {
	const origin = getSiteOrigin(await headers());
	const share = shareImageMetadataFields("/companion", {
		url: OG_DEFAULT_PATH,
		alt: APP_NAME,
	});
	const { title, description } = COMPANION_PAGE_META;

	return {
		title,
		description,
		alternates: { canonical: `${origin}/companion` },
		robots: { index: true, follow: true },
		openGraph: {
			...share.openGraph,
			title: `${title} · ${APP_NAME}`,
			description,
			url: `${origin}/companion`,
			type: "website",
		},
		twitter: {
			...share.twitter,
			title: `${title} · ${APP_NAME}`,
			description,
		},
	};
}

export default function CompanionRoutePage() {
	return <CompanionPage />;
}
