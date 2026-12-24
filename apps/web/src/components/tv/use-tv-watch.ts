"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import { authClient } from "@/lib/auth-client";
import {
	deleteTvWatchEpisode,
	fetchTvWatchByTv,
	patchTvWatch,
	postTvWatchCompleteSeason,
	postTvWatchMarkEpisode,
	postTvWatchMarkNext,
	postTvWatchStart,
} from "@/lib/still-api-fetch";
import { toast } from "@/lib/toast";
import type { TvWatchBundle, TvWatchStatus } from "@/lib/tv-watch-types";

/**
 * Hydrates `tv_watch` progress for the TV detail page — separate from diary logs
 * so patrons can track episodes without writing a diary entry every time.
 */
export function useTvWatch(tvId: number) {
	const { data: session, isPending } = authClient.useSession();
	const signedIn = Boolean(session?.user);
	const [hydrated, setHydrated] = useState(false);
	const [bundle, setBundle] = useState<TvWatchBundle | null>(null);
	const [busy, setBusy] = useState<
		null | "start" | "status" | "mark" | "episode" | "season"
	>(null);

	const watch = bundle?.watch ?? null;
	const watchedEpisodes = bundle?.watchedEpisodes ?? [];
	const nextEpisode = bundle?.nextEpisode ?? null;

	const watchedKeySet = useMemo(() => {
		const set = new Set<string>();
		for (const row of watchedEpisodes) {
			set.add(`${row.seasonNumber}:${row.episodeNumber}`);
		}
		return set;
	}, [watchedEpisodes]);

	const refresh = useCallback(async () => {
		const res = await fetchTvWatchByTv(tvId);
		if (!res.error && res.data) {
			setBundle(res.data);
		} else {
			setBundle({
				watch: null,
				show: null,
				watchedEpisodes: [],
				nextEpisode: null,
			});
		}
	}, [tvId]);

	useEffect(() => {
		// Until the session is known, nobody is a guest yet.
		if (isPending) return;
		let cancelled = false;
		(async () => {
			// Guests have no tv_watch row — hydrate empty without calling me endpoints.
			if (!signedIn) {
				setBundle({
					watch: null,
					show: null,
					watchedEpisodes: [],
					nextEpisode: null,
				});
				if (!cancelled) setHydrated(true);
				return;
			}
			await refresh();
			if (!cancelled) setHydrated(true);
		})();
		return () => {
			cancelled = true;
		};
	}, [refresh, signedIn, isPending]);

	function applyBundle(next: TvWatchBundle | null) {
		if (next) setBundle(next);
	}

	async function startWatching() {
		// TV hero “Start watching” is the guest-visible watch entry — same dialog as Quick Log.
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		setBusy("start");
		try {
			const result = await postTvWatchStart({ tvId });
			if (!result.ok || !result.data) {
				toast.failed("Couldn't start watching", () => startWatching());
				return;
			}
			applyBundle(result.data);
			toast.success("Started watching");
		} catch (err) {
			console.error("[use-tv-watch] start failed", err);
			toast.failed("Couldn't start watching", () => startWatching());
		} finally {
			setBusy(null);
		}
	}

	/** Checking something off starts tracking by itself. */
	async function watchIdForMarking(): Promise<string> {
		if (watch) return watch.id;
		const started = await postTvWatchStart({ tvId });
		const id = started.data?.watch?.id;
		if (!started.ok || !started.data || !id) {
			throw new Error("Tracking didn't start");
		}
		applyBundle(started.data);
		return id;
	}

	async function setStatus(status: TvWatchStatus) {
		if (!watch) return;
		setBusy("status");
		try {
			const result = await patchTvWatch(watch.id, { status });
			if (!result.ok || !result.data) {
				toast.failed("Couldn't update status", () => setStatus(status));
				return;
			}
			applyBundle(result.data);
		} catch (err) {
			console.error("[use-tv-watch] status failed", err);
			toast.failed("Couldn't update status", () => setStatus(status));
		} finally {
			setBusy(null);
		}
	}

	/** Checks off the whole season. The server adds it to the diary. */
	async function markSeasonComplete(seasonNumber: number) {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		const retry = () => markSeasonComplete(seasonNumber);
		setBusy("season");
		try {
			const id = await watchIdForMarking();
			const result = await postTvWatchCompleteSeason(id, seasonNumber);
			if (!result.ok || !result.data) {
				toast.failed("Couldn't mark the season", retry);
				return;
			}
			applyBundle(result.data);
			toast.success(`Season ${seasonNumber} watched. It's in your diary.`);
		} catch (err) {
			console.error("[use-tv-watch] season complete failed", err);
			toast.failed("Couldn't mark the season", retry);
		} finally {
			setBusy(null);
		}
	}

	async function markNextEpisode() {
		if (!watch) return;
		setBusy("mark");
		try {
			const result = await postTvWatchMarkNext(watch.id);
			if (!result.ok || !result.data) {
				toast.error("No next episode to mark");
				return;
			}
			applyBundle(result.data);
		} catch (err) {
			console.error("[use-tv-watch] mark-next failed", err);
			toast.failed("Couldn't mark episode", () => markNextEpisode());
		} finally {
			setBusy(null);
		}
	}

	async function toggleEpisodeWatched(
		seasonNumber: number,
		episodeNumber: number,
		watched: boolean,
	) {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		setBusy("episode");
		try {
			const id = await watchIdForMarking();
			const result = watched
				? await postTvWatchMarkEpisode(id, seasonNumber, episodeNumber)
				: await deleteTvWatchEpisode(id, seasonNumber, episodeNumber);
			if (!result.ok || !result.data) {
				toast.failed("Couldn't update progress", () =>
					toggleEpisodeWatched(seasonNumber, episodeNumber, watched),
				);
				return;
			}
			applyBundle(result.data);
		} catch (err) {
			console.error("[use-tv-watch] episode toggle failed", err);
			toast.failed("Couldn't update progress", () =>
				toggleEpisodeWatched(seasonNumber, episodeNumber, watched),
			);
		} finally {
			setBusy(null);
		}
	}

	const isActivelyTracking =
		watch?.status === "watching" || watch?.status === "rewatching";

	return {
		hydrated,
		watch,
		watchedEpisodes,
		watchedKeySet,
		nextEpisode,
		bundle,
		busy,
		isActivelyTracking,
		refresh,
		startWatching,
		setStatus,
		markNextEpisode,
		markSeasonComplete,
		toggleEpisodeWatched,
	};
}
