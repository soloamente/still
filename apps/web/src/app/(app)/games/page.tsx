import type { Metadata } from "next";
import { Suspense } from "react";

import { LobbyStickyChromeFallback } from "@/components/app/lobby-suspense-fallbacks";
import { HomeStickyChrome } from "@/components/home/home-sticky-chrome";
import { authServer } from "@/lib/auth-server";
import type { MeProfile } from "@/lib/fetch-me-profile";
import { buildPatronNavUserOrNull } from "@/lib/patron-nav-user";
import { serverApi } from "@/lib/server-api";

import { GamesLobbyCatalogue } from "./games-lobby-catalogue";

export const metadata: Metadata = { title: "Games" };
export const dynamic = "force-dynamic";

export default async function GamesPage() {
	const session = await authServer();
	const api = await serverApi();
	const profileRes = session
		? await api.api.profiles.me.get().catch(() => ({ data: null }))
		: { data: null };
	const profileData = profileRes.data as Exclude<MeProfile, null> | null;
	const stickyUser = buildPatronNavUserOrNull(session, profileData);

	return (
		<div className="flex flex-1 flex-col overflow-visible bg-background">
			<Suspense fallback={<LobbyStickyChromeFallback />}>
				<HomeStickyChrome user={stickyUser} />
			</Suspense>
			<Suspense
				fallback={
					<div className="px-4 py-16 text-center text-muted-foreground text-sm">
						Loading games…
					</div>
				}
			>
				<GamesLobbyCatalogue />
			</Suspense>
		</div>
	);
}
