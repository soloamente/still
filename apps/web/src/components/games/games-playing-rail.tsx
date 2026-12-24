"use client";

import { GamesPlayingTile } from "@/components/games/games-playing-tile";
import { PictureRail } from "@/components/home/picture-rail";
import type { GamePlayingEntry, LoadState } from "@/lib/games-for-you-client";

/**
 * The games the viewer marked Playing. Sits on the page like Continue watching
 * on `/home`, with wider pictures, the game's wordmark and hours played.
 */
export function GamesPlayingRail({
	state,
	onSaved,
}: {
	state: LoadState<GamePlayingEntry[]>;
	/** A log was changed from the row, so its games may have too. */
	onSaved: () => void;
}) {
	const items = state.status === "ready" ? state.data : [];
	if (items.length === 0) return null;

	return (
		<PictureRail
			heading="Playing"
			noun="games"
			contentKey={items.map((entry) => entry.igdbId).join(",")}
			bleed
		>
			{items.map((entry, index) => (
				<GamesPlayingTile
					key={entry.igdbId}
					entry={entry}
					priority={index < 3}
					onSaved={onSaved}
				/>
			))}
		</PictureRail>
	);
}
