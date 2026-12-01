import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListingDetailCircleAsync } from "@/components/detail/listing-detail-circle-async";
import type { MovieListForPageTab } from "@/components/movie/movie-detail-list-tile";
import {
	ogImageMetadataFields,
	ogTitleGamePath,
} from "@/lib/og/og-image-metadata";
import { stillApiOrigin } from "@/lib/still-api-origin";

import { type GameDetailPayload, GamesDetailView } from "../games-detail-view";

async function fetchGameDetail(id: number): Promise<GameDetailPayload | null> {
	const jar = await cookies();
	const res = await fetch(`${stillApiOrigin()}/api/games/${id}`, {
		headers: { cookie: jar.toString() },
		cache: "no-store",
	});
	if (res.status === 404) return null;
	if (!res.ok) throw new Error(`game detail ${res.status}`);
	return (await res.json()) as GameDetailPayload;
}

export async function generateMetadata({
	params,
}: {
	params: Promise<{ id: string }>;
}): Promise<Metadata> {
	const { id } = await params;
	const igdbId = Number.parseInt(id, 10);
	if (!Number.isFinite(igdbId)) return { title: "Game" };
	try {
		const game = await fetchGameDetail(igdbId);
		if (!game) return { title: "Game not found" };
		const share = ogImageMetadataFields(ogTitleGamePath(igdbId), game.title);
		return {
			title: game.title,
			openGraph: {
				...share.openGraph,
				title: game.title,
				url: `/games/${igdbId}`,
				type: "website",
			},
			twitter: { ...share.twitter, title: game.title },
		};
	} catch {
		return { title: "Game" };
	}
}

export default async function GameDetailPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const igdbId = Number.parseInt(id, 10);
	if (!Number.isFinite(igdbId)) notFound();

	let game: GameDetailPayload | null = null;
	try {
		game = await fetchGameDetail(igdbId);
	} catch {
		game = null;
	}
	if (!game) notFound();

	const jar = await cookies();
	let publicLists: MovieListForPageTab[] = [];
	try {
		const listsRes = await fetch(
			`${stillApiOrigin()}/api/games/${igdbId}/lists`,
			{
				headers: { cookie: jar.toString() },
				cache: "no-store",
			},
		);
		if (listsRes.ok) {
			publicLists = (await listsRes.json()) as MovieListForPageTab[];
		}
	} catch {
		publicLists = [];
	}

	return (
		<div className="flex flex-1 flex-col overflow-visible bg-background">
			<GamesDetailView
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
