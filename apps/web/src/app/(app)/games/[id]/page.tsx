import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { LobbyStickyChromeFallback } from "@/components/app/lobby-suspense-fallbacks";
import { HomeStickyChrome } from "@/components/home/home-sticky-chrome";
import type { MovieListForPageTab } from "@/components/movie/movie-detail-list-tile";
import { authServer } from "@/lib/auth-server";
import type { MeProfile } from "@/lib/fetch-me-profile";
import { buildPatronNavUserOrNull } from "@/lib/patron-nav-user";
import { serverApi } from "@/lib/server-api";
import { stillApiOrigin } from "@/lib/still-api-origin";

import { type GameDetailPayload, GamesDetailView } from "../games-detail-view";

export const dynamic = "force-dynamic";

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
		return { title: game.title };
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

	const session = await authServer();
	const api = await serverApi();
	const profileRes = session
		? await api.api.profiles.me.get().catch(() => ({ data: null }))
		: { data: null };
	const profileData = profileRes.data as Exclude<MeProfile, null> | null;
	const stickyUser = buildPatronNavUserOrNull(session, profileData);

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
			<Suspense fallback={<LobbyStickyChromeFallback />}>
				<HomeStickyChrome user={stickyUser} />
			</Suspense>
			<GamesDetailView game={game} publicLists={publicLists} />
		</div>
	);
}
