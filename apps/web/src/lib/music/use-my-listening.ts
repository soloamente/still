"use client";

import { useCallback, useEffect, useState } from "react";

import { startVisiblePoll } from "@/lib/document-visibility";
import { readCiderPlaying, useHasCider } from "./cider";
import { useMusicResource } from "./music-client";
import type { AlbumCard, MusicConnection, NowListening } from "./music-types";

/** The server keeps an answer this long, so asking sooner changes nothing. */
const SERVICE_POLL_MS = 20_000;
/** Cider is on the same computer: asking costs nothing and pausing shows at once. */
const CIDER_POLL_MS = 2_000;

const isSameState = (a: NowListening | null, b: NowListening | null) =>
	a?.title === b?.title &&
	a?.artistName === b?.artistName &&
	a?.coverUrl === b?.coverUrl &&
	a?.isPlaying === b?.isPlaying &&
	a?.isFavorite === b?.isFavorite;

function useCiderPlaying(isOn: boolean) {
	const [state, setState] = useState<{
		now: NowListening | null;
		isSettled: boolean;
	}>({ now: null, isSettled: false });
	const read = useCallback(async () => {
		const now = await readCiderPlaying().catch(() => null);
		setState((prev) =>
			prev.isSettled && isSameState(prev.now, now)
				? prev
				: { now, isSettled: true },
		);
	}, []);
	useEffect(() => {
		if (!isOn) return;
		void read();
		return startVisiblePoll(() => void read(), CIDER_POLL_MS);
	}, [isOn, read]);
	return isOn ? { ...state, read } : { now: null, isSettled: true, read };
}

/** What plays wins, then what is paused. Cider first: it answers right away. */
export function pickListening(
	cider: NowListening | null,
	service: NowListening | null,
): NowListening | null {
	if (cider?.isPlaying) return cider;
	return service?.isPlaying ? service : (cider ?? service);
}

/** The song on any connected service, with whether it is playing or paused. */
export function useMyListening(isSignedIn: boolean) {
	const connections = useMusicResource<{ connections: MusicConnection[] }>(
		isSignedIn ? "connections" : null,
	);
	const rows = connections.data?.connections ?? [];
	const hasCider =
		useHasCider() &&
		rows.some((row) => row.provider === "cider" && row.isConnected);
	const path = rows.some((row) => row.isConnected && row.canShowListening)
		? "listening/me"
		: null;
	const service = useMusicResource<{ now: NowListening | null }>(path);
	const { reload } = service;
	useEffect(() => {
		if (path) return startVisiblePoll(reload, SERVICE_POLL_MS);
	}, [path, reload]);
	const cider = useCiderPlaying(hasCider);

	const isSettled =
		!isSignedIn ||
		(connections.status !== "loading" &&
			cider.isSettled &&
			(!path || service.status !== "loading"));
	return {
		now: pickListening(cider.now, service.data?.now ?? null),
		isSettled,
		refresh: cider.read,
	};
}

/** The Sense album the playing song is on, when the catalogue has it. */
export function usePlayingAlbum(now: NowListening | null): AlbumCard | null {
	const query =
		now?.albumTitle && now.artistName
			? new URLSearchParams({ title: now.albumTitle, artist: now.artistName })
			: null;
	const { data } = useMusicResource<{ album: AlbumCard | null }>(
		query ? `listening/album?${query}` : null,
	);
	return data?.album ?? null;
}
