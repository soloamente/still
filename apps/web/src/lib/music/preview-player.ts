"use client";

import { toast } from "@/lib/toast";
import { CiderError, hasCiderToken } from "./cider";
import {
	allowQueueChanges,
	ciderClock,
	jumpInCider,
	leaveCider,
	leaveCiderAlone,
	needsCiderQueue,
	playAlbumInCider,
	playSongInCider,
	removeInCider,
	seekInCider,
	stepCider,
	toggleCider,
} from "./cider-player";
import { isSongBlocked } from "./explicit";
import { musicRequest } from "./music-client";
import { musicCoverUrl } from "./music-cover";
import type { AlbumPreviews } from "./music-types";
import {
	clearPlayer,
	type PreviewTrack,
	usePreviewPlayer,
} from "./player-store";
import { canRemoveAt, returnPlace, withAt, withoutAt } from "./queue-edit";
import { showExplicitNotice } from "./show-explicit-notice";

export { usePreviewPlayer };

const isCider = () => usePreviewPlayer.getState().source === "cider";

let audio: HTMLAudioElement | null = null;

/** One element for the whole app, so two clips can never play over each other. */
function player(): HTMLAudioElement {
	if (audio) return audio;
	const element = new Audio();
	element.preload = "auto";
	element.addEventListener("playing", () =>
		usePreviewPlayer.setState({ status: "playing", pendingId: null }),
	);
	element.addEventListener("waiting", () =>
		usePreviewPlayer.setState({ status: "loading" }),
	);
	element.addEventListener("pause", () => {
		const { status } = usePreviewPlayer.getState();
		if (!element.ended && status !== "idle" && !isCider()) {
			usePreviewPlayer.setState({ status: "paused" });
		}
	});
	element.addEventListener("ended", () => stepPreview(1));
	// A trailer or voice review with sound takes over.
	document.addEventListener(
		"play",
		(event) => {
			const other = event.target;
			if (other instanceof HTMLMediaElement && !other.muted) element.pause();
		},
		true,
	);
	audio = element;
	return element;
}

/** Seconds. Read on animation frames, not kept in state. */
export function playerClock(): { elapsed: number; duration: number } {
	if (isCider()) return ciderClock();
	return {
		elapsed: audio?.currentTime ?? 0,
		duration: audio && audio.duration > 0 ? audio.duration : 0,
	};
}

export function seekPlayer(seconds: number): void {
	if (isCider()) seekInCider(seconds);
	else if (audio) audio.currentTime = seconds;
}

async function playAt(queue: PreviewTrack[], index: number): Promise<void> {
	const track = queue[index];
	if (!track?.previewUrl) return stopPreview();
	const element = player();
	leaveCider();
	usePreviewPlayer.setState({
		source: "preview",
		isFavorite: null,
		queue,
		index,
		status: "loading",
		pendingId: track.songId,
	});
	element.src = track.previewUrl;
	try {
		await element.play();
	} catch (error) {
		// A newer request replaced this one: not a failure.
		if (error instanceof DOMException && error.name === "AbortError") return;
		stopPreview();
		throw error;
	}
}

export function stepPreview(by: 1 | -1): void {
	if (isCider()) {
		stepCider(by);
		return;
	}
	const { queue, index } = usePreviewPlayer.getState();
	playAt(queue, index + by).catch((error: unknown) =>
		console.warn("[music] preview failed", error),
	);
}

/** Plays a song further down the queue. */
export function playFromQueue(at: number): void {
	if (isCider()) {
		jumpInCider(at);
		return;
	}
	playAt(usePreviewPlayer.getState().queue, at).catch((error: unknown) => {
		console.warn("[music] preview failed", error);
		toast.failed("Couldn't play this", () => playFromQueue(at));
	});
}

/** Takes a clip out of the queue. Gives back how to undo it. */
function removeClip(at: number): () => Promise<void> {
	const { queue, index } = usePreviewPlayer.getState();
	const track = queue[at];
	if (!track) throw new Error("no such song in the queue");
	const rest = withoutAt(queue, at);
	if (at === index) {
		playAt(rest, index).catch((error: unknown) =>
			console.warn("[music] preview failed", error),
		);
	} else usePreviewPlayer.setState({ queue: rest });
	return async () => {
		const now = usePreviewPlayer.getState();
		if (now.source !== "preview") throw new Error("Cider plays now");
		if (now.status === "idle") return playAt([track], 0);
		const place = returnPlace(at, now.index, now.queue.length);
		usePreviewPlayer.setState({ queue: withAt(now.queue, place, track) });
	};
}

export async function removeFromQueue(at: number): Promise<void> {
	const { queue, index } = usePreviewPlayer.getState();
	const track = queue[at];
	if (!track || !canRemoveAt(queue.length, index, at)) return;
	try {
		const undo = isCider() ? await removeInCider(at) : removeClip(at);
		toast.undoable("Removed from the queue", {
			undo,
			undone: "Back in the queue",
			failed: "Couldn't put it back. The queue has changed.",
			art: {
				title: track.title,
				posterUrl: musicCoverUrl(track.coverUrl, 250),
			},
			isRemoval: true,
		});
	} catch (error) {
		if (!needsCiderQueue(error)) {
			console.warn("[music] removing from the queue failed", error);
			toast.failed("Couldn't remove this song", () => removeFromQueue(at));
			return;
		}
		toast.message("Cider doesn't let Sense change its queue yet", {
			action: {
				label: "Allow in Cider",
				onClick: () => void allowQueueChanges(),
			},
		});
	}
}

/** Ends a clip. Cider only leaves the bar: its music is the person's own. */
export function stopPreview(): void {
	leaveCiderAlone();
	leaveCider();
	clearPlayer();
	if (!audio) return;
	audio.pause();
	audio.removeAttribute("src");
}

export function togglePreview(): void {
	if (isCider()) {
		toggleCider();
		return;
	}
	if (!audio) return;
	if (audio.paused) {
		audio.play().catch((error: unknown) => {
			console.warn("[music] preview failed", error);
			stopPreview();
		});
	} else audio.pause();
}

/** Tries the whole song in Cider. False means: play the clip instead. */
async function inCider(play: () => Promise<boolean>): Promise<boolean> {
	if (!hasCiderToken()) return false;
	try {
		return await play();
	} catch (error) {
		console.warn("[music] Cider couldn't play this", error);
		toast.message(
			error instanceof CiderError && error.code === "UNREACHABLE"
				? "Cider isn't open, so this is a preview"
				: "Cider couldn't play this, so this is a preview",
		);
		return false;
	}
}

type Playable = {
	id: string;
	title: string;
	artistName: string;
	coverUrl: string | null;
};

type QueueSong = { songId: string; title: string; lengthMs?: number | null };

/** For Cider, which can do without the clips. Nobody's age is known then. */
const NO_PREVIEWS: AlbumPreviews = {
	appleMusicUrl: null,
	songs: [],
	explicitAccess: null,
};

function refuse(what: "song" | "album", previews: AlbumPreviews): void {
	stopPreview();
	showExplicitNotice(what, previews.explicitAccess);
}

let latestRequest = 0;

/**
 * Plays an album from `startSongId` on: whole songs in Cider when it is
 * connected, else the clips. Explicit songs are left out for people who may not
 * play them. Returns false when there is nothing to play and no reason was
 * shown. The first call must come from a click, as browsers ask.
 */
export async function playAlbumPreview(
	album: Playable,
	tracks: readonly QueueSong[] | null = null,
	startSongId: string | null = null,
): Promise<boolean> {
	const request = ++latestRequest;
	player().pause();
	usePreviewPlayer.setState({ pendingId: startSongId ?? album.id });
	try {
		const [previews, titles] = await Promise.all([
			musicRequest<AlbumPreviews>(`albums/${album.id}/previews`).catch(
				(error: unknown) => {
					// Cider can do without the clips.
					if (hasCiderToken()) return NO_PREVIEWS;
					throw error;
				},
			),
			tracks ??
				musicRequest<{ tracks: QueueSong[] }>(`albums/${album.id}`).then(
					(detail) => detail.tracks,
				),
		]);
		if (request !== latestRequest) return true;
		if (startSongId && isSongBlocked(previews, startSongId)) {
			refuse("song", previews);
			return true;
		}
		const playable = titles.filter(
			({ songId }) => !isSongBlocked(previews, songId),
		);
		if (titles.length > 0 && playable.length === 0) {
			refuse("album", previews);
			return true;
		}
		const isWhole = await inCider(() =>
			playAlbumInCider(
				album,
				playable,
				startSongId,
				previews.appleMusicUrl,
				previews.explicitAccess,
				() => request === latestRequest,
			),
		);
		if (isWhole || request !== latestRequest) return true;
		const queue = playable.flatMap(({ songId, title, lengthMs }) => {
			const found = previews.songs.find((entry) => entry.songId === songId);
			return found
				? [
						{
							songId,
							title,
							artistName: album.artistName,
							coverUrl: album.coverUrl,
							albumId: album.id,
							lengthMs: lengthMs ?? null,
							previewUrl: found.previewUrl,
							appleUrl: found.url ?? previews.appleMusicUrl,
						},
					]
				: [];
		});
		const start = startSongId
			? queue.findIndex((entry) => entry.songId === startSongId)
			: 0;
		if (!queue[start]) {
			stopPreview();
			return false;
		}
		await playAt(queue, start);
		return true;
	} catch (error) {
		if (request === latestRequest) stopPreview();
		throw error;
	}
}

export async function playSongPreview(
	song: Playable & { albumId: string | null },
): Promise<boolean> {
	const request = ++latestRequest;
	player().pause();
	usePreviewPlayer.setState({ pendingId: song.id });
	try {
		const previews = await musicRequest<AlbumPreviews>(
			`songs/${song.id}/previews`,
		).catch((error: unknown): AlbumPreviews => {
			if (hasCiderToken()) return NO_PREVIEWS;
			throw error;
		});
		if (request !== latestRequest) return true;
		if (isSongBlocked(previews, song.id)) {
			refuse("song", previews);
			return true;
		}
		const isWhole = await inCider(() =>
			playSongInCider(
				song,
				previews.songs[0]?.url ?? previews.appleMusicUrl,
				previews.explicitAccess,
				() => request === latestRequest,
			),
		);
		if (isWhole || request !== latestRequest) return true;
		const found = previews.songs[0];
		if (!found) {
			stopPreview();
			return false;
		}
		await playAt(
			[
				{
					songId: song.id,
					title: song.title,
					artistName: song.artistName,
					coverUrl: song.coverUrl,
					albumId: song.albumId,
					lengthMs: null,
					previewUrl: found.previewUrl,
					appleUrl: found.url ?? previews.appleMusicUrl,
				},
			],
			0,
		);
		return true;
	} catch (error) {
		if (request === latestRequest) stopPreview();
		throw error;
	}
}
