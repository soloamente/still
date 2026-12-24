import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdultContentBlockedState } from "@/components/detail/adult-content-blocked-state";
import { ListingDetailCircleAsync } from "@/components/detail/listing-detail-circle-async";
import {
	fetchGameDetailServer,
	fetchGamePublicListsServer,
} from "@/lib/fetch-game-detail-server";
import { parseGameDetailTab } from "@/lib/game-detail-sections";
import {
	buildGameJsonLd,
	gameMetaDescription,
	serializeJsonLd,
} from "@/lib/game-page-seo";
import {
	ogImageMetadataFields,
	ogTitleGamePath,
} from "@/lib/og/og-image-metadata";

import { getSiteOrigin } from "@/lib/site-origin";

import { GamesDetailView } from "../games-detail-view";

export async function generateMetadata({
	params,
}: {
	params: Promise<{ id: string }>;
}): Promise<Metadata> {
	const { id } = await params;
	const igdbId = Number.parseInt(id, 10);
	if (!Number.isFinite(igdbId)) return { title: "Game" };
	try {
		const game = await fetchGameDetailServer(igdbId);
		if (!game) return { title: "Game not found" };
		if ("adultBlocked" in game) {
			return { title: "Adult content", robots: { index: false } };
		}
		const share = ogImageMetadataFields(ogTitleGamePath(igdbId), game.title);
		const description = gameMetaDescription(game);
		return {
			title: game.title,
			description,
			alternates: { canonical: `/games/${igdbId}` },
			openGraph: {
				...share.openGraph,
				description,
				title: game.title,
				url: `/games/${igdbId}`,
				type: "website",
			},
			twitter: { ...share.twitter, title: game.title, description },
		};
	} catch {
		return { title: "Game" };
	}
}

export default async function GameDetailPage({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>;
	searchParams: Promise<{ tab?: string | string[] }>;
}) {
	const { id } = await params;
	const igdbId = Number.parseInt(id, 10);
	if (!Number.isFinite(igdbId)) notFound();

	// Detail and lists in parallel (the lists used to wait for the detail).
	const [game, publicLists] = await Promise.all([
		fetchGameDetailServer(igdbId).catch((error: unknown) => {
			console.error("[games] detail fetch failed", error);
			return null;
		}),
		fetchGamePublicListsServer(igdbId),
	]);
	if (!game) notFound();
	if ("adultBlocked" in game) {
		return (
			<div className="flex-1 bg-card">
				<AdultContentBlockedState />
			</div>
		);
	}
	const [{ tab }, requestHeaders] = await Promise.all([
		searchParams,
		headers(),
	]);
	const jsonLd = buildGameJsonLd(game, getSiteOrigin(requestHeaders));

	return (
		<div className="flex flex-1 flex-col overflow-visible bg-background">
			<script
				type="application/ld+json"
				// biome-ignore lint/security/noDangerouslySetInnerHtml: JSON with `<` escaped by serializeJsonLd
				dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
			/>
			<GamesDetailView
				initialTab={parseGameDetailTab(tab, game.steamAppId != null)}
				game={game}
				publicLists={publicLists}
				circle={
					<Suspense fallback={null}>
						<ListingDetailCircleAsync listingKind="game" id={String(igdbId)} />
					</Suspense>
				}
			/>
		</div>
	);
}
