import type { Metadata } from "next";
import { headers } from "next/headers";

import { APP_NAME } from "@/lib/app-brand";
import { shareImageMetadataFields } from "@/lib/link-previews/share-image";
import { OG_DEFAULT_PATH } from "@/lib/og/og-image-metadata";
import { getSiteOrigin } from "@/lib/site-origin";

export async function generateMetadata(): Promise<Metadata> {
	const origin = getSiteOrigin(await headers());
	const share = shareImageMetadataFields("/trust", {
		url: OG_DEFAULT_PATH,
		alt: APP_NAME,
	});
	const title = "Trust Center";
	const description = `Vendors and subprocessors that may handle personal data for ${APP_NAME}.`;

	return {
		title,
		description,
		alternates: { canonical: `${origin}/trust` },
		robots: { index: true, follow: true },
		openGraph: {
			...share.openGraph,
			title: `${title} · ${APP_NAME}`,
			description,
			url: `${origin}/trust`,
			type: "website",
		},
		twitter: {
			...share.twitter,
			title: `${title} · ${APP_NAME}`,
			description,
		},
	};
}

/** Body rendered by `(legal)/layout` → LegalDocumentPage. */
export default function TrustPage() {
	return null;
}
