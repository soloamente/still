"use client";

import { TooltipProvider } from "@still/ui/components/tooltip";
import IconHeart from "@still/ui/icons/heart";
import IconHeartFilled from "@still/ui/icons/heart-filled";
import { useState } from "react";

import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import { DetailIconTooltip } from "@/components/movie/detail-icon-tooltip";
import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import { DetailWatchlistButton } from "@/components/movie/detail-watchlist-button";
import {
	type MusicQuickLogArgs,
	useMusicQuickLog,
} from "@/components/music/music-quick-log-sheet";
import { authClient } from "@/lib/auth-client";
import { formatStoredLogRatingDisplay } from "@/lib/log-rating";
import { mirrorFavorite } from "@/lib/music/cider";
import {
	clearSyncedFavorite,
	type MusicTarget,
	saveMusicLog,
	setAlbumSaved,
} from "@/lib/music/music-client";
import { musicCoverUrl } from "@/lib/music/music-cover";
import { isOwned, statusLabel } from "@/lib/music/music-format";
import type { MusicLog } from "@/lib/music/music-types";
import { announceSavedFlight } from "@/lib/saved-flight";
import { toast } from "@/lib/toast";

/** Runs `action` for a signed-in viewer; a guest is asked to sign in instead. */
export function useSignedInAction(): (action: () => void) => void {
	const { data: session } = authClient.useSession();
	return (action) => (session?.user ? action() : openGuestAccountDialog());
}

/** Flips the heart at once and puts it back when saving fails. */
export function useFavorite(
	target: MusicTarget,
	log: Pick<MusicLog, "liked"> | null,
	onChange: (log: MusicLog) => void,
	/** Songs only: the heart also reaches Cider while the song plays there. */
	song?: { title: string; artistName: string },
	/** Favorited on a connected service, which counts as a heart here too. */
	isSynced = false,
) {
	const [isCleared, setIsCleared] = useState(false);
	const hasSyncedHeart = isSynced && !isCleared;
	const [pending, setPending] = useState<boolean | null>(null);
	const isLiked = pending ?? (log?.liked || hasSyncedHeart);
	const toggle = async () => {
		const next = !isLiked;
		setPending(next);
		try {
			if (!next && hasSyncedHeart && "songId" in target) {
				await clearSyncedFavorite(target.songId);
				setIsCleared(true);
			}
			// Only a heart from the service: there is no log to change, or to make.
			if (next || log?.liked) {
				onChange(await saveMusicLog(target, { liked: next }));
			}
			if (song) void mirrorFavorite(song, next);
		} catch {
			toast.failed("Couldn't update your favorites", toggle);
		} finally {
			setPending(null);
		}
	};
	return { isLiked, isBusy: pending !== null, toggle };
}

/** Log or edit, favorite, and (albums) Listen later. */
export function MusicActions({
	quickLog,
	saved,
	onLogChange,
}: {
	quickLog: Omit<MusicQuickLogArgs, "onChange">;
	/** Albums only. */
	saved?: { albumId: string; isSaved: boolean; onChange: (v: boolean) => void };
	onLogChange: (log: MusicLog | null) => void;
}) {
	const whenSignedIn = useSignedInAction();
	const openQuickLog = useMusicQuickLog((state) => state.open);
	const { log, target } = quickLog;
	const favorite = useFavorite(
		target,
		log,
		onLogChange,
		"songId" in target ? quickLog : undefined,
		quickLog.synced?.isFavorite,
	);
	const [isSaving, setIsSaving] = useState(false);

	async function toggleSaved() {
		if (!saved) return;
		const next = !saved.isSaved;
		setIsSaving(true);
		saved.onChange(next);
		try {
			await setAlbumSaved(saved.albumId, next);
			if (next) {
				announceSavedFlight({
					imageUrl: musicCoverUrl(quickLog.coverUrl, 250),
				});
			}
		} catch {
			saved.onChange(!next);
			toast.failed("Couldn't update Listen later", toggleSaved);
		} finally {
			setIsSaving(false);
		}
	}

	const addLabel = isOwned(quickLog.synced)
		? "songId" in target
			? "Rate song"
			: "Rate album"
		: "Add to diary";
	const label =
		log == null
			? addLabel
			: log.rating != null
				? `Your score ${formatStoredLogRatingDisplay(log.rating)}`
				: (statusLabel(log.status) ?? "Edit log");
	const isInLibrary = Boolean(quickLog.synced?.libraryOn) || log != null;
	const favoriteHint = favorite.isLiked
		? "Remove from favorites"
		: isInLibrary
			? "In your library. Press to favorite"
			: "Favorite";

	return (
		<TooltipProvider>
			<div className="flex items-center justify-center gap-2 sm:gap-3">
				<DetailIconTooltip label={favoriteHint}>
					<DetailMotionButton
						type="button"
						aria-label={
							isInLibrary && !favorite.isLiked
								? "Favorite, in your library"
								: "Favorite"
						}
						aria-pressed={favorite.isLiked}
						disabled={favorite.isBusy}
						onClick={() => whenSignedIn(() => void favorite.toggle())}
						className="inline-flex size-12 items-center justify-center rounded-full bg-background text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
					>
						{favorite.isLiked ? (
							<IconHeartFilled
								size="20px"
								aria-hidden
								className="text-red-500"
							/>
						) : (
							<IconHeart size="20px" aria-hidden />
						)}
					</DetailMotionButton>
				</DetailIconTooltip>
				<DetailMotionButton
					type="button"
					onClick={() =>
						whenSignedIn(() =>
							openQuickLog({ ...quickLog, onChange: onLogChange }),
						)
					}
					className="inline-flex min-h-12 min-w-36 items-center justify-center whitespace-nowrap rounded-full bg-foreground px-5 py-3 font-semibold text-background text-base tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-card"
				>
					{label}
				</DetailMotionButton>
				{saved ? (
					<DetailWatchlistButton
						inWatchlist={saved.isSaved}
						hydrated
						busy={isSaving}
						onToggle={() => whenSignedIn(() => void toggleSaved())}
						tooltip="Listen later"
						emptyAria="Save to Listen later"
						savedAria="Remove from Listen later"
					/>
				) : null}
			</div>
		</TooltipProvider>
	);
}
