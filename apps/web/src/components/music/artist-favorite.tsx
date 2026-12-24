"use client";

import IconHeart from "@still/ui/icons/heart";
import IconHeartFilled from "@still/ui/icons/heart-filled";
import { useState } from "react";

import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import { useSignedInAction } from "@/components/music/music-actions";
import { NotifyBellPill } from "@/components/people/person-detail-favorite-actions";
import { authClient } from "@/lib/auth-client";
import { setArtistFavorite, useMusicResource } from "@/lib/music/music-client";
import type { ArtistFavoriteState } from "@/lib/music/music-types";
import { toast } from "@/lib/toast";

const NONE: ArtistFavoriteState = { isFavorite: false, alertsEnabled: false };

/** Favorite an artist, and hear about their new albums. */
export function ArtistFavorite({ artistId }: { artistId: string }) {
	const { data: session } = authClient.useSession();
	const whenSignedIn = useSignedInAction();
	const saved = useMusicResource<ArtistFavoriteState>(
		session?.user ? `me/artists/${artistId}/favorite` : null,
	);
	const [changed, setChanged] = useState<ArtistFavoriteState | null>(null);
	const [isBusy, setIsBusy] = useState(false);
	const state = changed ?? saved.data ?? NONE;
	const isWaiting =
		isBusy || Boolean(session?.user && saved.status === "loading");

	async function change(next: ArtistFavoriteState) {
		setChanged(next);
		setIsBusy(true);
		try {
			await setArtistFavorite(artistId, next);
		} catch {
			setChanged(state);
			toast.failed("Couldn't update this artist", () => change(next));
		} finally {
			setIsBusy(false);
		}
	}

	const toggleFavorite = () =>
		void change(
			state.isFavorite ? NONE : { isFavorite: true, alertsEnabled: true },
		);
	const toggleAlerts = () =>
		void change({ isFavorite: true, alertsEnabled: !state.alertsEnabled });

	return (
		<div className="flex flex-wrap items-center justify-center gap-2.5">
			<DetailMotionButton
				type="button"
				aria-label="Favorite this artist"
				aria-pressed={state.isFavorite}
				disabled={isWaiting}
				onClick={() => whenSignedIn(toggleFavorite)}
				className="inline-flex min-h-12 min-w-36 items-center justify-center gap-2 rounded-full bg-background px-5 py-3 font-semibold text-foreground text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground sm:text-base"
			>
				{state.isFavorite ? (
					<IconHeartFilled size="18px" aria-hidden className="text-red-500" />
				) : (
					<IconHeart size="18px" aria-hidden />
				)}
				{state.isFavorite ? "Favorited" : "Favorite"}
			</DetailMotionButton>
			<NotifyBellPill
				on={state.alertsEnabled}
				busy={isWaiting}
				about="new albums"
				onToggle={() => whenSignedIn(toggleAlerts)}
			/>
		</div>
	);
}
