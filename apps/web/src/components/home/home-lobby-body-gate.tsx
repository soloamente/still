"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useRef } from "react";

import { CommunityLobbySkeleton } from "@/components/home/community-lobby-skeleton";
import { useHomeBrowseSurface } from "@/components/home/home-browse-surface-context";
import { HomeTmdbCatalogueGrid } from "@/components/home/home-tmdb-lobby-chrome";
import { TmdbLobbySkeleton } from "@/components/home/tmdb-lobby-skeleton";
import { useLobbyNavigation } from "@/components/lobby/lobby-navigation-provider";
import type { HomeBrowseSurface } from "@/lib/home-browse-surface";
import {
	keepsCatalogueFilterRowMounted,
	resolveLobbyBodyGateMode,
} from "@/lib/home-lobby-body-gate-mode";

/**
 * Swaps catalogue body during optimistic browse-surface navigation so patrons
 * never stare at the wrong lobby (Movies grid while Community pill is active).
 * Films ↔ Shows keeps the filter row mounted (`catalogueRegion="grid"` skeletons
 * only the posters). Community still replaces the whole body.
 */
export function HomeLobbyBodyGate({
	serverBrowse,
	children,
	catalogueRegion = "all",
}: {
	/** Browse branch the current RSC payload rendered — frozen until navigation. */
	serverBrowse: HomeBrowseSurface;
	children: ReactNode;
	/**
	 * `all` is the lobby body. `grid` is the poster area under a filter row that
	 * must stay mounted during Films ↔ Shows.
	 */
	catalogueRegion?: "all" | "grid";
}) {
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const { activeBrowse, urlBrowse: clientUrlBrowse } = useHomeBrowseSurface();
	const { isPending, navigate } = useLobbyNavigation();
	const syncRequestedRef = useRef(false);

	const gateInput = {
		activeBrowse,
		clientUrlBrowse,
		serverBrowse,
	};
	const mode = resolveLobbyBodyGateMode(gateInput);
	const keepFilterRow = keepsCatalogueFilterRowMounted(gateInput);

	// Session restore can move the client URL ahead of the server branch — pull RSC once.
	// The poster gate is nested, so only the lobby gate requests that sync.
	useEffect(() => {
		if (catalogueRegion === "grid") return;
		if (mode === "settled") {
			syncRequestedRef.current = false;
			return;
		}
		if (activeBrowse !== clientUrlBrowse || isPending) return;
		if (clientUrlBrowse === serverBrowse) return;
		if (syncRequestedRef.current) return;

		syncRequestedRef.current = true;
		const query = searchParams.toString();
		const href = query ? `${pathname}?${query}` : pathname;
		navigate(href);
	}, [
		activeBrowse,
		clientUrlBrowse,
		isPending,
		mode,
		navigate,
		pathname,
		searchParams,
		serverBrowse,
		catalogueRegion,
	]);

	if (catalogueRegion === "grid") {
		if (!keepFilterRow) return <>{children}</>;
		return (
			<HomeTmdbCatalogueGrid>
				<TmdbLobbySkeleton postersOnly />
			</HomeTmdbCatalogueGrid>
		);
	}

	if (mode === "community-pending") {
		return <CommunityLobbySkeleton />;
	}

	// Leaving Community still replaces the whole lobby, including its filter row.
	if (mode === "tmdb-pending" && !keepFilterRow) {
		return (
			<HomeTmdbCatalogueGrid>
				<TmdbLobbySkeleton />
			</HomeTmdbCatalogueGrid>
		);
	}

	return <>{children}</>;
}
