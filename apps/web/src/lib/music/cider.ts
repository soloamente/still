"use client";

import { create } from "zustand";

import { findSame, parseCatalogItem, parseSearch } from "./cider-match";
import {
	field,
	parseCiderAlbums,
	parseCiderPlayback,
	parseCiderPlayer,
	parseCiderPlays,
	parseCiderQueue,
	parseCiderSongs,
	parseLovedIds,
	text,
} from "./cider-parse";
import { announceMusicChange, musicRequest } from "./music-client";
import type { NowListening } from "./music-types";

/**
 * Cider is an Apple Music player with an API on the person's own computer.
 * Sense's server can't reach it, so the browser reads it and sends the library
 * over. The token stays in this browser. Docs: https://taproom.cider.sh/docs/api
 */
const CIDER = "http://127.0.0.1:10767/api/v2";
/** When the songs last arrived, so a sync without them is tried again. */
const SYNCED_KEY = "still:cider-synced:v2";
const TOKEN_KEY = "still:cider-token:v1";
/** Cider answers from this computer: slower than this means it isn't there. */
const TIMEOUT_MS = 8_000;
/** Library pages of a big library take Cider longer. */
const LIBRARY_TIMEOUT_MS = 25_000;
const PAGE = 100;
/** The server takes this much, see `ciderImport` in `music-connections.ts`. */
const MAX_ALBUMS = 3_000;
const MAX_SONGS = 40_000;
/** Songs per request: production takes 4.5 MB at most. */
const SONGS_PART = 4_000;
/** Pages asked for at the same time. */
const LANES = 4;

export class CiderError extends Error {
	/** `UNREACHABLE`, or the code Cider sent. */
	constructor(
		readonly code: string,
		readonly status: number | null = null,
	) {
		super(`cider ${code}`);
		this.name = "CiderError";
	}
}

function storedToken(): string | null {
	try {
		return window.localStorage.getItem(TOKEN_KEY);
	} catch {
		return null;
	}
}

const useCiderToken = create<{ token: string | null }>(() => ({
	token: typeof window === "undefined" ? null : storedToken(),
}));

function keepToken(token: string | null): void {
	useCiderToken.setState({ token });
	try {
		if (token) window.localStorage.setItem(TOKEN_KEY, token);
		else window.localStorage.removeItem(TOKEN_KEY);
	} catch (error) {
		// Storage can be off. The token then lasts until the page closes.
		console.warn("[music] couldn't keep the Cider token", error);
	}
}

function markSynced(at: number | null): void {
	try {
		if (at) window.localStorage.setItem(SYNCED_KEY, String(at));
		else window.localStorage.removeItem(SYNCED_KEY);
	} catch {
		// Without storage the library is read again on the next visit.
	}
}

export function lastCiderSync(): number {
	try {
		return Number(window.localStorage.getItem(SYNCED_KEY)) || 0;
	} catch {
		return 0;
	}
}

export function forgetCider(): void {
	keepToken(null);
	markSynced(null);
}

/** Whether this browser is allowed to talk to Cider. */
export const useHasCider = () => useCiderToken(({ token }) => token !== null);

async function call(
	path: string,
	init: RequestInit = {},
	timeoutMs = TIMEOUT_MS,
): Promise<unknown> {
	const { token } = useCiderToken.getState();
	let response: Response;
	try {
		response = await fetch(`${CIDER}/${path}`, {
			...init,
			headers: { ...init.headers, ...(token ? { apptoken: token } : {}) },
			signal: AbortSignal.timeout(timeoutMs),
		});
	} catch {
		throw new CiderError("UNREACHABLE");
	}
	const body: unknown = await response.json().catch(() => null);
	if (response.ok) return body;
	const code = field(field(body, "error"), "code") ?? field(body, "error");
	// The person removed Sense in Cider's settings.
	if (code === "UNAUTHORIZED_APP_TOKEN") forgetCider();
	throw new CiderError(
		typeof code === "string" ? code : `HTTP_${response.status}`,
		response.status,
	);
}

export async function readCiderPlaying(): Promise<NowListening | null> {
	return parseCiderPlayback(await call("playback"));
}

type FavoriteTarget = Pick<
	NowListening,
	"title" | "artistName" | "albumTitle" | "coverUrl" | "url"
>;

/**
 * Cider can only change the heart of the song that is playing. The synced copy
 * follows, so the diary's Favorites has it without another sync.
 */
export async function setCiderFavorite(
	song: FavoriteTarget,
	isFavorite: boolean,
): Promise<void> {
	await call("library/now-playing/rating", {
		method: "PUT",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ rating: isFavorite ? 1 : 0 }),
	});
	const { title, artistName, albumTitle, coverUrl, url } = song;
	await musicRequest("connections/cider/favorite", {
		method: "PUT",
		body: { title, artistName, albumTitle, coverUrl, url, isFavorite },
	});
	announceMusicChange();
}

/** A heart the person set in Cider reaches Sense when the song plays. */
export async function noteCiderFavorite(song: FavoriteTarget): Promise<void> {
	const { title, artistName, albumTitle, coverUrl, url } = song;
	const { synced } = await musicRequest<{ synced: { isFavorite: boolean } }>(
		`me/song-log?${new URLSearchParams({ title, artist: artistName })}`,
	);
	if (synced.isFavorite) return;
	await musicRequest("connections/cider/favorite", {
		method: "PUT",
		body: { title, artistName, albumTitle, coverUrl, url, isFavorite: true },
	});
	announceMusicChange();
}

const plain = (value: string) => value.trim().toLowerCase();

/** After a heart in Sense: the same in Cider, when that song is playing there. */
export async function mirrorFavorite(
	song: { title: string; artistName: string },
	isFavorite: boolean,
): Promise<void> {
	if (!useCiderToken.getState().token) return;
	try {
		const now = await readCiderPlaying();
		const isSame =
			now &&
			plain(now.title) === plain(song.title) &&
			plain(now.artistName) === plain(song.artistName);
		if (isSame && now.isFavorite !== isFavorite) {
			await setCiderFavorite(now, isFavorite);
		}
	} catch (error) {
		// The heart is saved in Sense. Cider is often just closed.
		console.warn("[music] favorite didn't reach Cider", error);
	}
}

const post = (path: string, body?: object) =>
	call(path, {
		method: "POST",
		...(body && {
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		}),
	});

export async function controlCider(
	action: "toggle" | "play" | "pause" | "next" | "previous",
): Promise<void> {
	await post(`playback/${action}`);
}

/** For code outside React. */
export const hasCiderToken = () => useCiderToken.getState().token !== null;

export async function readCiderPlayer() {
	return parseCiderPlayer(await call("playback"));
}

export async function seekCider(position: number): Promise<void> {
	await post("playback/seek", { position });
}

/** Replaces what plays now with this song, or this album from its first song. */
export async function playInCider(
	type: "songs" | "albums",
	id: string,
): Promise<void> {
	if (type === "songs") await post("playback/play-item", { type, id });
	else await post("playback/play-collection", { type, id, shuffle: false });
}

/** Needs the `queue` permission, which older connections don't have. */
export async function queueNextInCider(id: string): Promise<void> {
	await post("queue/add-next", { type: "songs", id });
}

export async function queueLastInCider(id: string): Promise<void> {
	await post("queue/add-later", { type: "songs", id });
}

/** Cider's own limit for one answer. */
const QUEUE_LIMIT = 200;

export async function readCiderQueue() {
	return parseCiderQueue(await call(`queue?limit=${QUEUE_LIMIT}`));
}

export async function jumpInCiderQueue(index: number): Promise<void> {
	await post("queue/jump", { index });
}

export async function moveInCiderQueue(
	from: number,
	to: number,
): Promise<void> {
	await post("queue/move", { from, to });
}

export async function dropFromCiderQueue(index: number): Promise<void> {
	await call(`queue/items/${index}`, { method: "DELETE" });
}

async function readCatalog(type: "songs" | "albums", id: string) {
	try {
		return parseCatalogItem(await call(`amapi/catalog/${type}/${id}`));
	} catch (error) {
		// Not sold in this person's country under that number.
		if (error instanceof CiderError && error.status === 404) return null;
		throw error;
	}
}

/** The same song or album in the person's own Apple Music store. */
export async function findInCider(
	type: "songs" | "albums",
	wanted: { title: string; artistName: string },
	knownId: string | null,
) {
	const known = knownId ? await readCatalog(type, knownId) : null;
	if (known) return known;
	const query = new URLSearchParams({
		term: `${wanted.artistName} ${wanted.title}`,
		types: type,
		limit: "15",
	});
	const found = findSame(
		parseSearch(await call(`amapi/search?${query}`), type),
		wanted,
	);
	return found && readCatalog(type, found.id);
}

/** Runs `read` for every item, a few at a time, and keeps the order. */
async function inLanes<T, R>(
	items: readonly T[],
	read: (item: T) => Promise<R>,
) {
	const results: R[] = [];
	for (let start = 0; start < items.length; start += LANES) {
		const batch = items.slice(start, start + LANES);
		results.push(...(await Promise.all(batch.map(read))));
	}
	return results;
}

/** Every page of a library list, up to `max` rows. */
async function readAll<T>(
	path: string,
	parse: (body: unknown) => T[],
	max: number,
): Promise<T[]> {
	const ask = (offset: number) =>
		call(
			`library/${path}?limit=${PAGE}&offset=${offset}`,
			{},
			LIBRARY_TIMEOUT_MS,
		);
	// One slow page out of eighty shouldn't lose the whole library.
	const readPage = (offset: number) => ask(offset).catch(() => ask(offset));
	const first = await readPage(0);
	const total = field(field(first, "meta"), "total");
	const offsets: number[] = [];
	if (typeof total === "number") {
		for (let at = PAGE; at < Math.min(total, max); at += PAGE) offsets.push(at);
	}
	const rest = await inLanes(offsets, readPage);
	return [first, ...rest].flatMap(parse).slice(0, max);
}

/** Null when Cider can't say which songs are favorites. */
async function readLovedIds(ids: string[]): Promise<Set<string> | null> {
	const batches: string[][] = [];
	for (let start = 0; start < ids.length; start += PAGE) {
		batches.push(ids.slice(start, start + PAGE));
	}
	try {
		const loved = await inLanes(batches, async (batch) => {
			const query = batch.map(encodeURIComponent).join(",");
			try {
				return parseLovedIds(
					await call(`amapi/raw/v1/me/ratings/library-songs?ids=${query}`),
				);
			} catch (error) {
				// Apple answers "not found" when none of them has a rating.
				if (error instanceof CiderError && error.status === 404) return [];
				throw error;
			}
		});
		return new Set(loved.flat());
	} catch (error) {
		console.warn("[music] Cider's favorites failed", error);
		return null;
	}
}

/** Undefined when it fails, so the copy in Sense stays. */
async function readSongs() {
	try {
		const songs = await readAll("songs", parseCiderSongs, MAX_SONGS);
		const loved = await readLovedIds(songs.map(({ externalId }) => externalId));
		return songs.map((song) => ({
			...song,
			...(loved ? { isFavorite: loved.has(song.externalId) } : {}),
		}));
	} catch (error) {
		console.warn("[music] Cider's songs failed", error);
		return undefined;
	}
}

async function readPlays() {
	try {
		return parseCiderPlays(await call("amapi/raw/v1/me/recent/played/tracks"));
	} catch (error) {
		// The albums are worth having without the recent plays.
		console.warn("[music] Cider's recent plays failed", error);
		return [];
	}
}

async function sendSongs(
	songs: NonNullable<Awaited<ReturnType<typeof readSongs>>>,
): Promise<void> {
	for (let from = 0; from < songs.length; from += SONGS_PART) {
		await musicRequest("connections/cider/songs", {
			method: "PUT",
			body: { from, songs: songs.slice(from, from + SONGS_PART) },
		});
	}
	if (songs.length === 0) return;
	await musicRequest("connections/cider/songs/end", {
		method: "PUT",
		body: { externalIds: songs.map(({ externalId }) => externalId) },
	});
}

/** Reads the library from Cider and hands it to Sense. False without the songs. */
async function runSync(): Promise<boolean> {
	const [albums, recent, songs] = await Promise.all([
		readAll("albums", parseCiderAlbums, MAX_ALBUMS),
		readPlays(),
		readSongs(),
	]);
	await musicRequest("connections/cider/import", {
		method: "PUT",
		body: { albums, recent },
	});
	if (songs) {
		await sendSongs(songs);
		markSynced(Date.now());
	}
	announceMusicChange();
	return songs !== undefined;
}

let running: Promise<boolean> | null = null;

/** One at a time: a second ask waits for the first. */
export function syncCider(): Promise<boolean> {
	running ??= runSync().finally(() => {
		running = null;
	});
	return running;
}

/** Cider asks the person first, and gives them two minutes. */
const APPROVAL_MS = 125_000;

/** Cider shows its own dialog, where the person allows this or not. */
async function askCider(): Promise<void> {
	const body = await call(
		"auth/request",
		{
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				app_name: "Sense",
				scopes: ["playback", "queue", "library"],
			}),
		},
		APPROVAL_MS,
	);
	const token = text(field(field(body, "data"), "token"));
	if (!token) throw new CiderError("AUTH_RESPONSE_MALFORMED");
	keepToken(token);
}

/** Connections from before full songs were allowed less. */
export const allowCiderQueue = askCider;

export async function connectCider(): Promise<boolean> {
	if (!hasCiderToken()) await askCider();
	return syncCider();
}

/** Null for a person who said no: they know. */
export function ciderErrorCopy(error: unknown): string | null {
	const code = error instanceof CiderError ? error.code : null;
	if (code === "AUTH_REQUEST_DENIED") return null;
	if (code === "UNREACHABLE") {
		return "Couldn't find Cider. Open it on this computer and try again.";
	}
	if (code === "AUTH_REQUEST_TIMEOUT") {
		return "Cider didn't get an answer. Connect again and choose Allow.";
	}
	if (code === "AUTH_REQUEST_BUSY") {
		return "Cider is already asking. Answer it there first.";
	}
	if (code === "AUTH_REQUEST_COOLDOWN" || code === "AUTH_REQUEST_BANNED") {
		return "Cider needs a break from requests. Try again in a few minutes.";
	}
	return "Couldn't connect Cider. Try again.";
}
