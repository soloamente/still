"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import { useCinematicAudio } from "@/components/cinema/sound-provider";
import { useQuickLog } from "@/components/log/quick-log-sheet";
import { authClient } from "@/lib/auth-client";
import { dispatchListingEngagementInvalidate } from "@/lib/listing-engagement-invalidate";
import type { MyTvLog } from "@/lib/my-tv-log";
import { announceSavedFlight } from "@/lib/saved-flight";
import {
	deleteWatchlistTvItem,
	fetchMyLogsForTv,
	fetchWatchlistCheckTv,
	patchLog,
	postLog,
	postWatchlistAdd,
} from "@/lib/still-api-fetch";
import { toast } from "@/lib/toast";
import {
	countTvLogsInScope,
	findLatestTvLogInScope,
} from "@/lib/tv-log-scope-prior";
import {
	presentTvSeasonScore,
	presentTvTitleScore,
	tvEditorAverageSeed,
} from "@/lib/tv-score-presentation";
import { showWatchlistRemovedToast } from "@/lib/watchlist-removed-toast";

export type { MyTvLog } from "@/lib/my-tv-log";

/**
 * Diary + watchlist hydration for TV detail — same contract as `useMovieDetailUserState`
 * but hits `/by-tv` and `/watchlist/check/tv` so numeric ids never collide with films.
 */
export function useTvDetailUserState(
	tvId: number,
	title: string,
	options?: {
		posterUrl?: string | null;
		averageRating?: number | null;
	},
) {
	const { play } = useCinematicAudio();
	const openQuickLog = useQuickLog((s) => s.open);
	const { data: session } = authClient.useSession();
	const signedIn = Boolean(session?.user);

	const [hydrated, setHydrated] = useState(false);
	const [myLogs, setMyLogs] = useState<MyTvLog[]>([]);
	const [inWatchlist, setInWatchlist] = useState(false);

	const [busy, setBusy] = useState<null | "watchlist" | "like">(null);

	const latestLog = useMemo(() => myLogs[0] ?? null, [myLogs]);

	const notifyEngagementInvalidate = useCallback(() => {
		dispatchListingEngagementInvalidate({
			listingKind: "tv",
			listingId: tvId,
		});
	}, [tvId]);

	const refreshUserState = useCallback(async () => {
		const [logsRes, wlRes] = await Promise.all([
			fetchMyLogsForTv(tvId),
			fetchWatchlistCheckTv(tvId),
		]);
		if (!logsRes.error && Array.isArray(logsRes.data)) {
			const rows = logsRes.data as MyTvLog[];
			setMyLogs(rows);
		} else {
			setMyLogs([]);
		}
		const wlPayload = wlRes.data as { inWatchlist?: boolean } | null;
		if (!wlRes.error && wlPayload)
			setInWatchlist(Boolean(wlPayload.inWatchlist));
		else setInWatchlist(false);
	}, [tvId]);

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

	function handleOpenQuickLog(
		scope?: {
			logScope?: "show" | "season" | "episode";
			seasonNumber?: number;
			episodeNumber?: number;
		},
		openOpts?: { asRewatch?: boolean },
	) {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		const logScope = scope?.logScope ?? "show";
		const averageSeed = childAverageSeed(logScope, scope?.seasonNumber);
		const scopeTarget = {
			logScope,
			seasonNumber: scope?.seasonNumber ?? null,
			episodeNumber: scope?.episodeNumber ?? null,
		};
		const scopedPrior = countTvLogsInScope(myLogs, scopeTarget);
		const isRewatch = openOpts?.asRewatch ?? scopedPrior > 0;
		openQuickLog({
			tvId,
			movieTitle: title,
			posterUrl: options?.posterUrl ?? undefined,
			averageRating: options?.averageRating ?? undefined,
			priorLogCount: scopedPrior,
			priorLiked: myLogs.some((row) => row.liked),
			priorTvLogs: myLogs,
			rewatch: isRewatch,
			logScope: scope?.logScope,
			seasonNumber: scope?.seasonNumber,
			episodeNumber: scope?.episodeNumber,
			derivedScoreNote: averageSeed?.label,
			derivedRating: averageSeed?.stored,
			onSuccess: () => {
				void play("reel-clack", { category: "feedback" }).catch(
					() => undefined,
				);
				void refreshUserState();
				notifyEngagementInvalidate();
			},
		});
	}

	function handleEditLog(log: MyTvLog) {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		if (!log) return;
		const watchVenue =
			log.watchVenue === "theaters" || log.watchVenue === "streaming"
				? log.watchVenue
				: "streaming";
		const scope = log.logScope ?? "show";
		const averageSeed =
			scope === "episode"
				? null
				: childAverageSeed(scope, log.seasonNumber ?? undefined);
		openQuickLog({
			logId: log.id,
			tvId,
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
			logScope: scope,
			seasonNumber: log.seasonNumber ?? undefined,
			episodeNumber: log.episodeNumber ?? undefined,
			derivedScoreNote: averageSeed?.label,
			derivedRating: averageSeed?.stored,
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

	function handleEditLatestLog() {
		const showLog = findLatestTvLogInScope(myLogs, { logScope: "show" });
		if (showLog) {
			handleEditLog(showLog);
			return;
		}
		handleOpenQuickLog({ logScope: "show" });
	}

	function childAverageSeed(
		scope: "show" | "season" | "episode",
		seasonNumber?: number,
	) {
		if (scope === "episode") return null;
		if (scope === "season") {
			if (seasonNumber == null) return null;
			return tvEditorAverageSeed(
				"season",
				presentTvSeasonScore(myLogs, seasonNumber),
			);
		}
		return tvEditorAverageSeed("show", presentTvTitleScore(myLogs));
	}

	async function toggleWatchlist() {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		setBusy("watchlist");
		try {
			if (inWatchlist) {
				const result = await deleteWatchlistTvItem(tvId);
				if (!result.ok) {
					toast.failed("Couldn't remove from watchlist", () =>
						toggleWatchlist(),
					);
					return;
				}
				showWatchlistRemovedToast({
					media: { tvId },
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
				const result = await postWatchlistAdd({ tvId });
				if (!result.ok) {
					console.error(
						"[tv-detail-user-state] watchlist failed",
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
					tvId,
					watchedAt: new Date().toISOString(),
					liked: true,
				});
				if (!result.ok) {
					toast.error("Couldn't like this show yet");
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
		handleEditLog,
		handleEditLatestLog,
		toggleWatchlist,
		toggleHeart,
	};
}
