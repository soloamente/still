import type { Metadata } from "next";
import { Suspense } from "react";

import { LobbyPosterGridFallback } from "@/components/app/lobby-catalogue-loading";
import { MusicLobbyCatalogue } from "@/components/music/music-lobby-catalogue";
import { MusicLobbyHero } from "@/components/music/music-lobby-hero";
import { MusicLobbyTop } from "@/components/music/music-lobby-top";
import { authServer } from "@/lib/auth-server";
import { shareImageMetadataFields } from "@/lib/link-previews/share-image";

const share = shareImageMetadataFields("/music", {
	url: "/og/default",
	alt: "Sense",
});

export const metadata: Metadata = {
	title: "Music",
	description:
		"Popular, new and upcoming albums. Hear previews, rate songs and keep a listening diary.",
	alternates: { canonical: "/music" },
	openGraph: { title: "Music", ...share.openGraph },
	twitter: { title: "Music", ...share.twitter },
};

export default async function MusicPage() {
	const session = await authServer();
	return (
		<div className="flex flex-1 flex-col gap-2.5 overflow-visible bg-background">
			<h1 className="sr-only">Music</h1>
			<MusicLobbyHero isSignedIn={Boolean(session)} />
			{session ? <MusicLobbyTop /> : null}
			<Suspense fallback={<LobbyPosterGridFallback />}>
				<MusicLobbyCatalogue />
			</Suspense>
		</div>
	);
}
