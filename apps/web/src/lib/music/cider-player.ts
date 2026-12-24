"use client";

import { isDocumentHidden } from "@/lib/document-visibility";
import { toast } from "@/lib/toast";
import {
	allowCiderQueue,
	CiderError,
	ciderErrorCopy,
	controlCider,
	dropFromCiderQueue,
	findInCider,
	jumpInCiderQueue,
	moveInCiderQueue,
	playInCider,
	queueLastInCider,
	queueNextInCider,
	readCiderPlayer,
	readCiderQueue,
	seekCider,
} from "./cider";
import {
	appleIds,
	placeInCiderQueue,
	placeInQueue,
	planCiderMoves,
} from "./cider-match";
import { playableInCider } from "./explicit";
import type { ExplicitAccess, NowListening } from "./music-types";
import {
	clearPlayer,
	type PreviewTrack,
	usePreviewPlayer,
} from "./player-store";
import { returnPlace, withAt, withoutAt } from "./queue-edit";

/**
 * Whole songs, played by the Cider app on this computer. Cider holds the queue,
 * so an album goes on with this tab in the background; Sense follows along.
 */

const POLL_MS = 1_000;
/** An album takes Cider a few seconds to load. */
const START_WAIT_MS = 12_000;

type QueueSong = { id: string; title: string };

/** Apple's id for each track of the queue, in the same order. */
let appleSongs: QueueSong[] = [];
/** Whether Cider has the rest of the queue too, so its own "next" is right. */
let isQueued = false;
/** Settles when Cider has been given the rest of the queue. */
let queueing: Promise<void> = Promise.resolve();
/** Set until Cider plays what was asked. */
let start: { title: string; deadline: number; rest: QueueSong[] } | null = null;
let clock = { at: 0, elapsed: 0, duration: 0 };
let poll: ReturnType<typeof setInterval> | undefined;
/** Goes up with every start, so answers about the last one are dropped. */
let session = 0;
let hasAskedForQueue = false;
/** Answers in a row without a song, or with one that isn't in the queue. */
let misses = 0;
let strays = 0;
const MISSES_ALLOWED = 5;
const STRAYS_ALLOWED = 3;
/** The person stopped following, so only their own press starts it again. */
let isLeftAlone = false;

const isOn = () => usePreviewPlayer.getState().source === "cider";

export function ciderClock(): { elapsed: number; duration: number } {
	const isRunning = usePreviewPlayer.getState().status === "playing";
	const since = isRunning ? (performance.now() - clock.at) / 1000 : 0;
	return {
		elapsed: Math.min(clock.elapsed + since, clock.duration),
		duration: clock.duration,
	};
}

/** "Stop following Cider". The music itself goes on over there. */
export function leaveCiderAlone(): void {
	isLeftAlone = isOn();
}

/** Stops following. The music itself goes on in Cider. */
export function leaveCider(): void {
	session += 1;
	misses = 0;
	strays = 0;
	start = null;
	clearInterval(poll);
}

/** Connected before Sense asked to change the queue. */
export const needsCiderQueue = (error: unknown): boolean =>
	error instanceof CiderError && error.code === "INSUFFICIENT_SCOPE";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Cider adds a song a moment after it says yes. */
const ORDER_TRIES = 4;
const ORDER_WAIT_MS = 400;

/**
 * Autoplay, or an older queue, can be in between. Reads the queue back and puts
 * these songs right after the one that plays, first to last.
 */
async function orderQueue(songs: QueueSong[], mine: number): Promise<void> {
	for (let left = ORDER_TRIES; left > 0; left -= 1) {
		const { items, position } = await readCiderQueue();
		const isComplete = songs.every(
			(song) => placeInCiderQueue(items, song, 0) >= 0,
		);
		const moves = planCiderMoves(items, position, songs);
		for (const { from, to } of moves) {
			if (mine !== session) return;
			await moveInCiderQueue(from, to);
		}
		if (isComplete && moves.length === 0) return;
		await wait(ORDER_WAIT_MS);
		if (mine !== session) return;
	}
}

async function queueRest(songs: QueueSong[]): Promise<void> {
	const mine = session;
	try {
		// First to last, so a song that ends meanwhile is followed by the right one.
		for (const { id } of songs) {
			if (mine !== session) return;
			await queueLastInCider(id);
		}
		await orderQueue(songs, mine);
		if (mine === session) isQueued = true;
	} catch (error) {
		const isBlocked = needsCiderQueue(error);
		if (!isBlocked) console.warn("[music] Cider's queue failed", error);
		if (!isBlocked || hasAskedForQueue) return;
		hasAskedForQueue = true;
		toast.message("Cider only plays this song. Let Sense queue the rest?", {
			action: {
				label: "Allow in Cider",
				onClick: () => void allow(songs, mine),
			},
		});
	}
}

export async function allowQueueChanges(): Promise<void> {
	try {
		await allowCiderQueue();
		toast.message("Cider allows it now. Try again.");
	} catch (error) {
		const copy = ciderErrorCopy(error);
		if (copy) toast.error(copy);
	}
}

async function allow(songs: QueueSong[], mine: number): Promise<void> {
	try {
		await allowCiderQueue();
		if (mine === session) await queueRest(songs);
	} catch (error) {
		const copy = ciderErrorCopy(error);
		if (copy) toast.error(copy);
	}
}

/** A song Sense didn't start, so only what Cider says about it is known. */
const strayTrack = (now: NowListening): PreviewTrack => ({
	songId: "",
	title: now.title,
	artistName: now.artistName,
	coverUrl: now.coverUrl,
	albumId: null,
	lengthMs: null,
	previewUrl: null,
	appleUrl: now.url,
});

async function follow(): Promise<void> {
	const mine = session;
	const playing = await readCiderPlayer().catch(() => null);
	if (mine !== session || !isOn()) return;
	const { queue, index } = usePreviewPlayer.getState();

	if (start) {
		const hasStarted =
			playing && placeInQueue([start.title], playing.title, 0) === 0;
		if (!hasStarted && performance.now() < start.deadline) return;
		const { rest } = start;
		start = null;
		if (hasStarted && rest.length > 0) queueing = queueRest(rest);
	}
	if (!playing) {
		misses += 1;
		if (misses < MISSES_ALLOWED) return;
		leaveCider();
		return clearPlayer();
	}
	misses = 0;

	clock = {
		at: performance.now(),
		elapsed: playing.elapsed,
		duration: playing.duration,
	};
	const place = placeInQueue(
		appleSongs.map(({ title }) => title),
		playing.title,
		index,
	);
	const shared = {
		status: playing.isPlaying ? ("playing" as const) : ("paused" as const),
		pendingId: null,
		isFavorite: playing.isFavorite ?? false,
	};
	if (place >= 0) {
		strays = 0;
		return usePreviewPlayer.setState({ ...shared, index: place });
	}
	// Between two songs Cider can name another for a moment.
	strays += 1;
	if (strays < STRAYS_ALLOWED && queue[index]?.songId) return;
	// Autoplay, or the person chose something else in Cider: show that.
	appleSongs = [{ id: "", title: playing.title }];
	isQueued = true;
	const isSame =
		queue[index]?.songId === "" && queue[index]?.title === playing.title;
	usePreviewPlayer.setState({
		...shared,
		index: 0,
		queue: isSame ? queue : [strayTrack(playing)],
	});
}

export const refreshCider = () => follow();

function startPolling(): void {
	// A hidden tab only waits for the start, so the rest still gets queued.
	poll = setInterval(() => {
		if (start || !isDocumentHidden()) void follow();
	}, POLL_MS);
}

/**
 * Opens the player on what Cider already plays. `isAsked` is for a press: it
 * works after "Stop following Cider" too.
 */
export function joinCider(now: NowListening, isAsked = false): void {
	if (isAsked) isLeftAlone = false;
	if (isLeftAlone || usePreviewPlayer.getState().status !== "idle") return;
	leaveCider();
	appleSongs = [{ id: "", title: now.title }];
	isQueued = true;
	clock = { at: performance.now(), elapsed: 0, duration: 0 };
	usePreviewPlayer.setState({
		source: "cider",
		queue: [strayTrack(now)],
		index: 0,
		status: now.isPlaying ? "playing" : "paused",
		pendingId: null,
		isFavorite: now.isFavorite ?? false,
	});
	startPolling();
	void follow();
}

function begin(queue: PreviewTrack[], index: number, rest: QueueSong[]): void {
	leaveCider();
	isLeftAlone = false;
	const song = appleSongs[index];
	const track = queue[index];
	if (!song || !track) return;
	clock = { at: performance.now(), elapsed: 0, duration: 0 };
	start = {
		title: song.title,
		deadline: performance.now() + START_WAIT_MS,
		rest,
	};
	usePreviewPlayer.setState({
		source: "cider",
		queue,
		index,
		status: "loading",
		pendingId: track.songId,
		isFavorite: null,
	});
	startPolling();
}

type Playable = {
	id: string;
	title: string;
	artistName: string;
	coverUrl: string | null;
};

const toTrack = (
	item: Playable,
	song: { songId: string; title: string; lengthMs?: number | null },
	albumId: string | null,
): PreviewTrack => ({
	songId: song.songId,
	title: song.title,
	artistName: item.artistName,
	coverUrl: item.coverUrl,
	albumId,
	lengthMs: song.lengthMs ?? null,
	previewUrl: null,
	appleUrl: null,
});

/**
 * Plays the album from `startSongId` on. False when Apple Music doesn't have it
 * or something newer was asked for meanwhile.
 */
export async function playAlbumInCider(
	album: Playable,
	tracks: readonly {
		songId: string;
		title: string;
		lengthMs?: number | null;
	}[],
	startSongId: string | null,
	appleUrl: string | null,
	access: ExplicitAccess | null,
	isLatest: () => boolean,
): Promise<boolean> {
	const found = await findInCider("albums", album, appleIds(appleUrl).albumId);
	if (!found || !isLatest()) return false;
	const playable = playableInCider(found.tracks, access);
	const titles = playable.map(({ title }) => title);
	let after = -1;
	const pairs = tracks.flatMap((track) => {
		const place = placeInQueue(titles, track.title, after + 1);
		const song = playable[place];
		if (!song) return [];
		after = place;
		return [{ song, track: toTrack(album, track, album.id) }];
	});
	const index = startSongId
		? pairs.findIndex(({ track }) => track.songId === startSongId)
		: 0;
	const first = pairs[index];
	if (!first) return false;

	// Cider would play the explicit songs too.
	const isWholeAlbum =
		playable.length === found.tracks.length &&
		first.song.id === found.tracks[0]?.id;
	if (isWholeAlbum) await playInCider("albums", found.id);
	else await playInCider("songs", first.song.id);
	if (!isLatest()) return true;
	appleSongs = pairs.map(({ song }) => song);
	isQueued = isWholeAlbum;
	begin(
		pairs.map(({ track }) => track),
		index,
		isWholeAlbum ? [] : pairs.slice(index + 1).map(({ song }) => song),
	);
	return true;
}

export async function playSongInCider(
	song: Playable & { albumId: string | null },
	appleUrl: string | null,
	access: ExplicitAccess | null,
	isLatest: () => boolean,
): Promise<boolean> {
	const found = await findInCider("songs", song, appleIds(appleUrl).songId);
	if (!found || !isLatest()) return false;
	if (playableInCider([found], access).length === 0) return false;
	await playInCider("songs", found.id);
	if (!isLatest()) return true;
	appleSongs = [found];
	// One song: what comes after it is Cider's own choice.
	isQueued = true;
	begin(
		[toTrack(song, { songId: song.id, title: song.title }, song.albumId)],
		0,
		[],
	);
	return true;
}

async function tell(action: () => Promise<void>): Promise<void> {
	try {
		await action();
		await follow();
	} catch {
		toast.failed("Couldn't reach Cider", () => void tell(action));
	}
}

export function toggleCider(): void {
	const { status } = usePreviewPlayer.getState();
	const { elapsed } = ciderClock();
	clock = { ...clock, at: performance.now(), elapsed };
	// Shown at once; the next answer corrects it if Cider didn't listen.
	if (status === "playing") usePreviewPlayer.setState({ status: "paused" });
	else if (status === "paused") {
		usePreviewPlayer.setState({ status: "playing" });
	}
	void tell(() => controlCider(status === "playing" ? "pause" : "play"));
}

export function stepCider(by: 1 | -1): void {
	const at = usePreviewPlayer.getState().index + by;
	// By its place, not Cider's "next": that follows shuffle, or a queue that is
	// still being filled.
	if (appleSongs[at]?.id) {
		jumpInCider(at);
		return;
	}
	void tell(() => controlCider(by === 1 ? "next" : "previous"));
}

/** Plays one song of the queue and gives Cider the ones after it again. */
async function playFrom(at: number): Promise<void> {
	const { queue } = usePreviewPlayer.getState();
	const song = appleSongs[at];
	if (!song) return;
	const rest = appleSongs.slice(at + 1);
	await playInCider("songs", song.id);
	isQueued = rest.length === 0;
	begin(queue, at, rest);
}

/** Until Cider plays this song, its answers are still about the last one. */
function expect(at: number): void {
	const song = appleSongs[at];
	if (!song) return;
	start = {
		title: song.title,
		deadline: performance.now() + START_WAIT_MS,
		rest: [],
	};
	clock = { at: performance.now(), elapsed: 0, duration: 0 };
	usePreviewPlayer.setState({ index: at, status: "loading" });
}

export function jumpInCider(at: number): void {
	const song = appleSongs[at];
	if (!song) return;
	void tell(async () => {
		await queueing;
		if (!isQueued) return playFrom(at);
		const { items, position } = await readCiderQueue().catch(
			(error: unknown) => {
				if (needsCiderQueue(error)) return { items: [], position: 0 };
				throw error;
			},
		);
		const place = placeInCiderQueue(items, song, position);
		if (place < 0) return playFrom(at);
		await jumpInCiderQueue(place);
		expect(at);
	});
}

/** Takes a song out of the queue here and in Cider. Gives back how to undo it. */
export async function removeInCider(at: number): Promise<() => Promise<void>> {
	const { queue, index } = usePreviewPlayer.getState();
	const mine = session;
	const songs = appleSongs;
	const song = songs[at];
	const track = queue[at];
	if (!song || !track) throw new Error("no such song in the queue");
	const isCurrent = at === index;
	// Gone at once; put back below when Cider says no.
	appleSongs = withoutAt(songs, at);
	usePreviewPlayer.setState({ queue: withoutAt(queue, at) });
	if (isCurrent) expect(index);
	try {
		await queueing;
		if (isQueued) {
			const { items, position } = await readCiderQueue();
			const place = placeInCiderQueue(items, song, isCurrent ? 0 : position);
			if (isCurrent) await controlCider("next");
			if (place >= 0) await dropFromCiderQueue(place);
		} else if (isCurrent) await playFrom(index);
	} catch (error) {
		if (mine === session) {
			start = null;
			appleSongs = songs;
			usePreviewPlayer.setState({ queue, index });
		}
		throw error;
	}
	return () => returnToCider(track, song, at);
}

async function returnToCider(
	track: PreviewTrack,
	song: { id: string; title: string },
	at: number,
): Promise<void> {
	if (!isOn()) throw new Error("Cider isn't playing any more");
	if (isQueued) await queueNextInCider(song.id);
	const { queue, index } = usePreviewPlayer.getState();
	const place = returnPlace(at, index, queue.length);
	const later = place - (index + 1);
	appleSongs = withAt(appleSongs, place, song);
	usePreviewPlayer.setState({ queue: withAt(queue, place, track) });
	if (!isQueued || later === 0) return;
	const { items, position } = await readCiderQueue();
	const from = placeInCiderQueue(items, song, position);
	const to = Math.min(from + later, items.length - 1);
	if (from >= 0) await moveInCiderQueue(from, to);
}

export function seekInCider(seconds: number): void {
	clock = { ...clock, at: performance.now(), elapsed: seconds };
	// The next answer has the new place; asking now can still give the old one.
	seekCider(seconds).catch(() =>
		toast.failed("Couldn't reach Cider", () => seekInCider(seconds)),
	);
}
