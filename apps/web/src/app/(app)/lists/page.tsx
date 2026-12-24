import type { Metadata } from "next";
import { Suspense } from "react";

import { LobbyStickyChromeFallback } from "@/components/app/lobby-suspense-fallbacks";
import { HomeStickyChrome } from "@/components/home/home-sticky-chrome";
import { ListsLobbySectionRsc } from "@/components/list/lists-lobby-section-rsc";
import { authServer } from "@/lib/auth-server";
import type { MeProfile } from "@/lib/fetch-me-profile";
import { parseListsLobbyKind } from "@/lib/lists-lobby-kind";
import { parseListsLobbyOrder } from "@/lib/lists-lobby-order";
import { buildPatronNavUserOrNull } from "@/lib/patron-nav-user";
import { readCatalogMonochromePeersOnHoverPref } from "@/lib/profile-preferences";
import { serverApi } from "@/lib/server-api";

export const metadata: Metadata = { title: "Lists" };

export default async function ListsPage({
	searchParams,
}: {
	searchParams: Promise<{ order?: string; kind?: string }>;
}) {
	const sp = await searchParams;
	const lobbyOrder = parseListsLobbyOrder(sp.order);
	const lobbyKind = parseListsLobbyKind(sp.kind);

	const session = await authServer();

	// Guests browse an empty lobby — do not hit profile.
	const api = session ? await serverApi() : null;
	const profileRes = api
		? await api.api.profiles.me.get().catch(() => ({ data: null }))
		: { data: null };
	const profileData = profileRes.data as Exclude<MeProfile, null> | null;

	const stickyUser = session
		? buildPatronNavUserOrNull(session, profileData)
		: null;
	const monochromePeersOnHover = readCatalogMonochromePeersOnHoverPref(
		profileData?.preferences ?? null,
	);

	return (
		<div className="flex flex-1 flex-col overflow-visible bg-background">
			<Suspense fallback={<LobbyStickyChromeFallback />}>
				<HomeStickyChrome user={stickyUser} />
			</Suspense>

			<ListsLobbySectionRsc
				signedIn={Boolean(session)}
				order={lobbyOrder}
				kind={lobbyKind}
				monochromePeersOnHover={monochromePeersOnHover}
			/>
		</div>
	);
}
