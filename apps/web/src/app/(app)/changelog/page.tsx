import type { Metadata } from "next";

import { ChangelogView } from "@/components/changelog/changelog-view";
import { APP_NAME } from "@/lib/app-brand";
import { PRODUCT_CHANGELOG_RELEASES } from "@/lib/product-changelog";
import { serverApi } from "@/lib/server-api";

export const metadata: Metadata = {
	title: "Changelog",
	description: `Release notes and product updates for ${APP_NAME}.`,
};

/** Every patron credited in the changelog. */
function creditedHandles(): string[] {
	const handles = new Set<string>();
	for (const release of PRODUCT_CHANGELOG_RELEASES) {
		for (const item of release.items) {
			if (item.thanks) handles.add(item.thanks.handle.toLowerCase());
		}
	}
	return [...handles];
}

/**
 * Display names for credit chips via the light public-profile search.
 * Private or missing profiles fall back to the handle in the chip.
 */
async function resolveThanksNames(): Promise<Record<string, string>> {
	const handles = creditedHandles();
	if (handles.length === 0) return {};
	const api = await serverApi();
	const entries = await Promise.all(
		handles.map(async (handle) => {
			try {
				const res = await api.api.profiles.search.get({
					query: { q: handle, limit: "8" },
				});
				const hits = Array.isArray(res.data) ? res.data : [];
				const hit = hits.find(
					(h: { handle?: string | null; displayName?: string | null }) =>
						h.handle?.toLowerCase() === handle,
				);
				const name = hit?.displayName?.trim();
				return name ? ([handle, name] as const) : null;
			} catch {
				return null;
			}
		}),
	);
	return Object.fromEntries(
		entries.filter((entry): entry is readonly [string, string] => !!entry),
	);
}

/**
 * Patron-facing product changelog — full release history for What's New deep links.
 */
export default async function ChangelogPage() {
	const thanksNames = await resolveThanksNames();
	return (
		<ChangelogView
			releases={PRODUCT_CHANGELOG_RELEASES}
			thanksNames={thanksNames}
		/>
	);
}
