import type { Metadata } from "next";
import { Suspense } from "react";

import { LobbyPosterGridFallback } from "@/components/app/lobby-catalogue-loading";
import { fetchMeProfile, PROFILE_FETCH_FAILED } from "@/lib/fetch-me-profile";
import { readCatalogMonochromePeersOnHoverPref } from "@/lib/profile-preferences";

import { GamesLobbyCatalogue } from "./games-lobby-catalogue";
import { GamesLobbyTop } from "./games-lobby-top";

export const metadata: Metadata = { title: "Games" };

export default async function GamesPage() {
	const profileResult = await fetchMeProfile();
	const mePrefs =
		profileResult === PROFILE_FETCH_FAILED
			? null
			: (profileResult?.preferences ?? null);
	// Same hover as the /home catalogue: lift + optional monochrome peers.
	const monochromePeersOnHover = readCatalogMonochromePeersOnHoverPref(mePrefs);
	// Guests get PROFILE_FETCH_FAILED (401) or null; only a real profile shows the personal top.
	const signedIn =
		profileResult != null && profileResult !== PROFILE_FETCH_FAILED;
	return (
		<div className="flex flex-1 flex-col gap-2.5 overflow-visible bg-background">
			{/* Like /home: daily pick hero, the Playing row on the page, then the catalogue. */}
			<GamesLobbyTop signedIn={signedIn} />
			<Suspense fallback={<LobbyPosterGridFallback />}>
				<GamesLobbyCatalogue monochromePeersOnHover={monochromePeersOnHover} />
			</Suspense>
		</div>
	);
}
