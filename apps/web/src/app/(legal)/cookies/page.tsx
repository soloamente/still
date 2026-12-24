import type { Metadata } from "next";
import { headers } from "next/headers";

import { APP_NAME } from "@/lib/app-brand";
import { getLegalPolicy } from "@/lib/legal-policy-bodies";
import { shareImageMetadataFields } from "@/lib/link-previews/share-image";
import { OG_DEFAULT_PATH } from "@/lib/og/og-image-metadata";
import { getSiteOrigin } from "@/lib/site-origin";

export async function generateMetadata(): Promise<Metadata> {
	const origin = getSiteOrigin(await headers());
	const share = shareImageMetadataFields("/cookies", {
		url: OG_DEFAULT_PATH,
		alt: APP_NAME,
	});
	const policy = getLegalPolicy("cookies");

	return {
		title: policy.title,
		description: policy.description,
		alternates: { canonical: `${origin}/cookies` },
		robots: { index: true, follow: true },
		openGraph: {
			...share.openGraph,
			title: `${policy.title} · ${APP_NAME}`,
			description: policy.description,
			url: `${origin}/cookies`,
			type: "website",
		},
		twitter: {
			...share.twitter,
			title: `${policy.title} · ${APP_NAME}`,
			description: policy.description,
		},
	};
}

/** Body rendered by `(legal)/layout` → LegalDocumentPage. */
export default function CookiesPage() {
	return null;
}
