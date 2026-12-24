"use client";

import { useCallback, useEffect, useState } from "react";
import { create } from "zustand";

import { stillApiOrigin } from "@/lib/still-api-origin";
import type { ArtistFavoriteState, MusicLog } from "./music-types";

/** Thrown with the server's own sentence when it sent one. */
export class MusicRequestError extends Error {
	constructor(
		readonly status: number,
		message: string,
	) {
		super(message);
		this.name = "MusicRequestError";
	}
}

async function readError(res: Response): Promise<string> {
	const text = await res.text().catch(() => "");
	try {
		const body = JSON.parse(text) as { error?: unknown; message?: unknown };
		return String(body.error ?? body.message ?? "");
	} catch {
		return text;
	}
}

export async function musicRequest<T>(
	path: string,
	init: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
	const res = await fetch(`${stillApiOrigin()}/api/music/${path}`, {
		method: init.method ?? "GET",
		credentials: "include",
		cache: "no-store",
		signal: init.signal,
		...(init.body === undefined
			? {}
			: {
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(init.body),
				}),
	});
	if (!res.ok) throw new MusicRequestError(res.status, await readError(res));
	return (await res.json()) as T;
}

/** Goes up whenever the viewer logs or saves something, so open lists ask again. */
const useMusicVersion = create<{ version: number }>(() => ({ version: 0 }));

export function announceMusicChange(): void {
	useMusicVersion.setState((state) => ({ version: state.version + 1 }));
}

/** What `PUT /logs` takes. Anything left out stays as it was. */
export type MusicLogPatch = Partial<Omit<MusicLog, "id">>;
export type MusicTarget = { albumId: string } | { songId: string };

export async function saveMusicLog(
	target: MusicTarget,
	patch: MusicLogPatch,
): Promise<MusicLog> {
	const { log } = await musicRequest<{ log: MusicLog }>("logs", {
		method: "PUT",
		body: { ...target, ...patch },
	});
	announceMusicChange();
	return log;
}

/** Takes the heart off a song that a connected service brought in. */
export async function clearSyncedFavorite(songId: string): Promise<void> {
	await musicRequest(`songs/${encodeURIComponent(songId)}/synced-favorite`, {
		method: "DELETE",
	});
	announceMusicChange();
}

export async function deleteMusicLog(logId: string): Promise<void> {
	await musicRequest(`logs/${encodeURIComponent(logId)}`, { method: "DELETE" });
	announceMusicChange();
}

export async function setAlbumSaved(
	albumId: string,
	isSaved: boolean,
): Promise<void> {
	await musicRequest(`saved/${albumId}`, {
		method: isSaved ? "PUT" : "DELETE",
	});
	announceMusicChange();
}

export async function setArtistFavorite(
	artistId: string,
	next: ArtistFavoriteState,
): Promise<void> {
	await musicRequest(
		`me/artists/${encodeURIComponent(artistId)}/favorite`,
		next.isFavorite
			? { method: "PUT", body: { alertsEnabled: next.alertsEnabled } }
			: { method: "DELETE" },
	);
	announceMusicChange();
}

export type MusicResource<T> = {
	data: T | null;
	status: "loading" | "ready" | "error";
	reload: () => void;
};

/**
 * `path` null waits. A reload keeps what is on screen until the new answer is
 * here. `me/…` paths ask again after the viewer logs or saves something.
 */
export function useMusicResource<T>(path: string | null): MusicResource<T> {
	const version = useMusicVersion((s) =>
		path?.startsWith("me/") ? s.version : 0,
	);
	const [state, setState] = useState<{
		path: string | null;
		data: T | null;
		status: MusicResource<T>["status"];
	}>({ path: null, data: null, status: "loading" });
	const [run, setRun] = useState(0);
	const reload = useCallback(() => setRun((n) => n + 1), []);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `run` and `version` ask again for the same path
	useEffect(() => {
		if (!path) return;
		const controller = new AbortController();
		musicRequest<T>(path, { signal: controller.signal })
			.then((data) => setState({ path, data, status: "ready" }))
			.catch((error: unknown) => {
				if (controller.signal.aborted) return;
				console.warn("[music] request failed", path, error);
				setState((prev) => ({
					path,
					data: prev.path === path ? prev.data : null,
					status: "error",
				}));
			});
		return () => controller.abort();
	}, [path, run, version]);

	const isCurrent = state.path === path;
	return {
		data: isCurrent ? state.data : null,
		status: isCurrent ? state.status : "loading",
		reload,
	};
}
