"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import { useCinematicAudio } from "@/components/cinema/sound-provider";
import { useQuickLog } from "@/components/log/quick-log-sheet";
import { authClient } from "@/lib/auth-client";
import { dispatchListingEngagementInvalidate } from "@/lib/listing-engagement-invalidate";
import type { LogCategoryRatings } from "@/lib/log-category-ratings";
import { announceSavedFlight } from "@/lib/saved-flight";
import {
	deleteWatchlistItem,
	fetchMyLogsForMovie,
	fetchWatchlistCheck,
	patchLog,
	postLog,
	postWatchlistAdd,
} from "@/lib/still-api-fetch";
import { toast } from "@/lib/toast";
import { showWatchlistRemovedToast } from "@/lib/watchlist-removed-toast";

/** One row returned by `GET /api/logs/me/by-movie/:movieId` (full `log` row from Drizzle). */
export interface MyMovieLog {
	id: string;
	liked: boolean;
	rewatch?: boolean;
	rating?: number | null;
	categoryRatings?: LogCategoryRatings | null;
	note?: string | null;
	watchedAt?: string | null;
	containsSpoilers?: boolean;
	/** In-cinema vs at-home — from `GET /api/logs/me/by-movie/:id`. */
	watchVenue?: string | null;
	visibility?: "public" | "followers" | "friends" | "private";
}

/**
 * Shared diary + watchlist hydration for movie detail surfaces (`MovieActions`, hero cluster).
 * Keeps `/logs/me/by-movie` + `/watchlist/check` in one place so mutations stay consistent.
 */
export function useMovieDetailUserState(
	movieId: number,
	title: string,
	options?: {
		posterUrl?: string | null;
		/** TMDb or Sense community average on 0–10 for the log slider ghost bar. */
		averageRating?: number | null;
	},
) {
	const { play } = useCinematicAudio();
	const openQuickLog = useQuickLog((s) => s.open);
	const { data: session } = authClient.useSession();
	const signedIn = Boolean(session?.user);

	/** Until this flips false we avoid flashing misleading default labels before GETs land. */
	const [hydrated, setHydrated] = useState(false);
	const [myLogs, setMyLogs] = useState<MyMovieLog[]>([]);
	const [inWatchlist, setInWatchlist] = useState(false);

	const [busy, setBusy] = useState<null | "watchlist" | "like">(null);

	const latestLog = useMemo(() => myLogs[0] ?? null, [myLogs]);

	/** Engagement chips listen for this to refetch community totals after mutations. */
	const notifyEngagementInvalidate = useCallback(() => {
		dispatchListingEngagementInvalidate({
			listingKind: "movie",
			listingId: movieId,
		});
	}, [movieId]);

	/** Refetch authoritative flags after mutations (cheap — two tiny GETs). */
	const refreshUserState = useCallback(async () => {
		const [logsRes, wlRes] = await Promise.all([
			fetchMyLogsForMovie(movieId),
			fetchWatchlistCheck(movieId),
		]);
		if (!logsRes.error && Array.isArray(logsRes.data)) {
			const rows = logsRes.data as MyMovieLog[];
			setMyLogs(rows);
		} else {
			setMyLogs([]);
		}
		const wlPayload = wlRes.data as { inWatchlist?: boolean } | null;
		if (!wlRes.error && wlPayload)
			setInWatchlist(Boolean(wlPayload.inWatchlist));
		else setInWatchlist(false);
	}, [movieId]);

	useEffect(() => {
		let cancelled = false;
		(async () => {
			// Guests have no diary/watchlist — mark hydrated without calling me endpoints.
			if (!signedIn) {
				setMyLogs([]);
				setInWatchlist(false);
				if (!cancelled) setHydrated(true);
				return;
			}
			await refreshUserState();
			if (!cancelled) setHydrated(true);
		})();
		return () => {
			cancelled = true;
		};
	}, [refreshUserState, signedIn]);

	function handleOpenQuickLog(openOpts?: { asRewatch?: boolean }) {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		const isRewatch = openOpts?.asRewatch ?? myLogs.length > 0;
		openQuickLog({
			movieId,
			movieTitle: title,
			posterUrl: options?.posterUrl ?? undefined,
			averageRating: options?.averageRating ?? undefined,
			priorLogCount: myLogs.length,
			priorLiked: myLogs.some((row) => row.liked),
			rewatch: isRewatch,
			onSuccess: () => {
				void play("reel-clack", { category: "feedback" }).catch(
					() => undefined,
				);
				void refreshUserState();
				notifyEngagementInvalidate();
			},
		});
	}

	function handleEditLatestLog() {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		const log = latestLog;
		if (!log) return;
		const watchVenue =
			log.watchVenue === "theaters" || log.watchVenue === "streaming"
				? log.watchVenue
				: "streaming";
		openQuickLog({
			logId: log.id,
			movieId,
			movieTitle: title,
			posterUrl: options?.posterUrl ?? undefined,
			averageRating: options?.averageRating ?? undefined,
			watchedAt: log.watchedAt ?? undefined,
			rating: log.rating ?? null,
			categoryRatings: log.categoryRatings,
			note: log.note ?? null,
			liked: log.liked,
			rewatch: log.rewatch,
			watchVenue,
			...(log.visibility ? { visibility: log.visibility } : {}),
			onSuccess: () => {
				void play("reel-clack", { category: "feedback" }).catch(
					() => undefined,
				);
				void refreshUserState();
				notifyEngagementInvalidate();
			},
		});
	}

	async function toggleWatchlist() {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		setBusy("watchlist");
		try {
			if (inWatchlist) {
				const result = await deleteWatchlistItem(movieId);
				if (!result.ok) {
					toast.failed("Couldn't remove from watchlist", () =>
						toggleWatchlist(),
					);
					return;
				}
				showWatchlistRemovedToast({
					media: { movieId },
					title,
					posterUrl: options?.posterUrl,
					onRestored: () => {
						setInWatchlist(true);
						void refreshUserState();
						notifyEngagementInvalidate();
					},
				});
				setInWatchlist(false);
			} else {
				const result = await postWatchlistAdd({ movieId });
				if (!result.ok) {
					console.error(
						"[movie-detail-user-state] watchlist failed",
						result.error,
					);
					toast.failed("Couldn't update your watchlist", () =>
						toggleWatchlist(),
					);
					return;
				}
				toast.success("Added to your watchlist", {
					art: { title, posterUrl: options?.posterUrl },
					icon: "bookmark",
				});
				setInWatchlist(true);
				announceSavedFlight({ imageUrl: options?.posterUrl });
			}
			await refreshUserState();
			notifyEngagementInvalidate();
		} catch (err) {
			console.error(err);
			toast.failed("Couldn't update your watchlist", () => toggleWatchlist());
		} finally {
			setBusy(null);
		}
	}

	async function toggleHeart() {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		setBusy("like");
		try {
			if (!latestLog) {
				const result = await postLog({
					movieId,
					watchedAt: new Date().toISOString(),
					liked: true,
				});
				if (!result.ok) {
					toast.error("Couldn't like this film yet");
					return;
				}
				void play("reel-clack", { category: "feedback" }).catch(
					() => undefined,
				);
				toast.success("Added to favorites", {
					art: { title, posterUrl: options?.posterUrl },
					icon: "heart",
				});
				await refreshUserState();
				notifyEngagementInvalidate();
				return;
			}
			const flipped = !latestLog.liked;
			const patched = await patchLog(latestLog.id, { liked: flipped });
			if (!patched.ok) {
				toast.failed("Couldn't update favorites", () => toggleHeart());
				return;
			}
			toast.success(flipped ? "Added to favorites" : "Removed from favorites", {
				art: { title, posterUrl: options?.posterUrl },
				icon: flipped ? "heart" : undefined,
			});
			await refreshUserState();
			notifyEngagementInvalidate();
		} catch (err) {
			console.error(err);
			if (latestLog)
				toast.failed("Couldn't update favorites", () => toggleHeart());
			// Retrying a first favorite could write the diary log twice.
			else toast.error("Couldn't update favorites. Try again.");
		} finally {
			setBusy(null);
		}
	}

	return {
		hydrated,
		myLogs,
		inWatchlist,
		busy,
		latestLog,
		refreshUserState,
		handleOpenQuickLog,
		handleEditLatestLog,
		toggleWatchlist,
		toggleHeart,
	};
}
