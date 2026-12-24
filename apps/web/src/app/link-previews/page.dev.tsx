import { readFile } from "node:fs/promises";
import type { Metadata } from "next";

import { notFound } from "next/navigation";
import { Suspense } from "react";
// Allo's @font-face rules only (no element styles), so the frames and the capture can use it.
import "allo-font/allo.css";

import { LinkPreviewsTool } from "@/components/link-previews/link-previews-tool";
import {
	listSources,
	readManifest,
	savedFileInfo,
} from "@/lib/link-previews/server/manifest-store";
import {
	CATALOGUE_FILE,
	REGISTRY_PATH,
} from "@/lib/link-previews/server/paths";
import {
	OG_CATALOGUE_CONFIG,
	type OgCatalogueConfig,
	parseCatalogueConfig,
} from "@/lib/og/og-catalogue-card";

/**
 * Link Previews — dev-only tool for the site's share images. Only `next dev` serves
 * `*.dev.tsx` (see `pageExtensions` in next.config.ts); never linked, never in the sitemap.
 */

export const metadata: Metadata = {
	title: { absolute: "Link Previews" },
	robots: { index: false, follow: false },
};

/** Read fresh from disk (the JSON import is a build-time snapshot). */
async function readCatalogueConfig(): Promise<OgCatalogueConfig> {
	try {
		const parsed = parseCatalogueConfig(
			JSON.parse(await readFile(CATALOGUE_FILE, "utf8")),
		);
		return typeof parsed === "string" ? OG_CATALOGUE_CONFIG : parsed;
	} catch {
		return OG_CATALOGUE_CONFIG;
	}
}

async function LinkPreviewsContent() {
	const manifest = await readManifest();
	const files = Object.fromEntries(
		await Promise.all(
			manifest.entries.map(
				async (entry) => [entry.id, await savedFileInfo(entry)] as const,
			),
		),
	);
	const sources = await listSources(manifest);
	const catalogue = await readCatalogueConfig();
	return (
		<LinkPreviewsTool
			manifest={manifest}
			files={files}
			sources={sources}
			registryPath={REGISTRY_PATH}
			catalogue={catalogue}
		/>
	);
}

export default function LinkPreviewsPage() {
	if (process.env.NODE_ENV !== "development") notFound();
	return (
		<Suspense fallback={null}>
			<LinkPreviewsContent />
		</Suspense>
	);
}
