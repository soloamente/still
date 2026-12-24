"use client";

import { GamesForYouHero } from "@/components/games/games-for-you-hero";
import { GamesPlayingRail } from "@/components/games/games-playing-rail";
import { useGamesForYou, useGamesPlaying } from "@/lib/games-for-you-client";

/** Signed-in /games top: daily pick hero, then the Playing row. Loads after the shell paints. */
export function GamesLobbyTop({ signedIn }: { signedIn: boolean }) {
	const forYou = useGamesForYou(signedIn);
	const playing = useGamesPlaying(signedIn);
	if (!signedIn) return null;
	return (
		<div className="flex flex-col gap-2.5">
			<GamesForYouHero state={forYou} />
			{/* The row stands on the page itself, with the same room as on `/home`. */}
			<div className="py-3 empty:hidden">
				<GamesPlayingRail state={playing.state} onSaved={playing.reload} />
			</div>
		</div>
	);
}
