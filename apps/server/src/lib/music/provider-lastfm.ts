import { createHash } from "node:crypto";
import { env } from "@still/env/server";
import { MusicSourceError, requestJson } from "./music-sources";
import {
	httpsUrl,
	LIBRARY_LIMIT,
	type ProviderListen,
	type ProviderReader,
	RECENT_LIMIT,
} from "./provider-types";

const API = "https://ws.audioscrobbler.com/2.0/";
/** Last.fm's grey star, sent when it has no cover. */
const NO_COVER = "2a96cbd8b46e442fc41c2b86b821562f";

export function isLastfmConfigured(): boolean {
	return Boolean(env.LASTFM_API_KEY && env.LASTFM_API_SECRET);
}

export function lastfmAuthorizeUrl(callback: string): string {
	return `https://www.last.fm/api/auth/?${new URLSearchParams({
		api_key: env.LASTFM_API_KEY ?? "",
		cb: callback,
	})}`;
}

/** Every parameter in alphabetical order, then the secret. */
export function signLastfm(
	params: Record<string, string>,
	secret: string,
): string {
	const text = Object.keys(params)
		.sort()
		.map((key) => `${key}${params[key]}`)
		.join("");
	return createHash("md5").update(`${text}${secret}`, "utf8").digest("hex");
}

/** The account name is all we keep: everything we read on Last.fm is public. */
export async function readLastfmAccount(token: string): Promise<string> {
	const params = {
		api_key: env.LASTFM_API_KEY ?? "",
		method: "auth.getSession",
		token,
	};
	const query = new URLSearchParams({
		...params,
		api_sig: signLastfm(params, env.LASTFM_API_SECRET ?? ""),
		format: "json",
	});
	const answer = (await requestJson(`${API}?${query}`)) as {
		session?: { name?: string };
	};
	if (!answer.session?.name)
		throw new MusicSourceError("Last.fm sent no session", null);
	return answer.session.name;
}

async function lastfmGet<T>(
	method: string,
	user: string,
	params: Record<string, string>,
): Promise<T> {
	return (await requestJson(
		`${API}?${new URLSearchParams({
			...params,
			method,
			user,
			api_key: env.LASTFM_API_KEY ?? "",
			format: "json",
		})}`,
	)) as T;
}

type LastfmImage = { "#text"?: string }[];
type LastfmTrack = {
	name?: string;
	url?: string;
	artist?: { "#text"?: string; name?: string };
	album?: { "#text"?: string };
	image?: LastfmImage;
	date?: { uts?: string };
	"@attr"?: { nowplaying?: string };
};

function cover(images: LastfmImage | undefined): string | null {
	const url = images?.at(-1)?.["#text"];
	return url && !url.includes(NO_COVER) ? httpsUrl(url) : null;
}

const isPlaying = (track: LastfmTrack) => track["@attr"]?.nowplaying === "true";

export function mapLastfmTrack(track: LastfmTrack): ProviderListen | null {
	if (!track.name) return null;
	return {
		title: track.name,
		artistName: track.artist?.["#text"] ?? track.artist?.name ?? "",
		albumTitle: track.album?.["#text"] || null,
		coverUrl: cover(track.image),
		url: httpsUrl(track.url),
		playedAt: track.date?.uts ? new Date(Number(track.date.uts) * 1000) : null,
		albumMbid: null,
	};
}

/** Last.fm sends a lone result as an object instead of a list. */
function asList<T>(value: T | T[] | undefined): T[] {
	if (value === undefined) return [];
	return Array.isArray(value) ? value : [value];
}

async function readTracks(
	user: string,
	limit: number,
	more: Record<string, string> = {},
): Promise<LastfmTrack[]> {
	const answer = await lastfmGet<{
		recenttracks?: { track?: LastfmTrack | LastfmTrack[] };
	}>("user.getRecentTracks", user, { ...more, limit: String(limit) });
	return asList(answer.recenttracks?.track);
}

/** The most Last.fm sends at once, and how many times to ask. */
const PLAYS_PAGE = 200;
const PLAYS_PAGES = 10;

export const lastfmReader: ProviderReader = {
	async plays(accountName, since) {
		const plays: ProviderListen[] = [];
		for (let page = 1; page <= PLAYS_PAGES; page += 1) {
			const tracks = await readTracks(accountName, PLAYS_PAGE, {
				from: String(Math.floor(since.getTime() / 1000)),
				page: String(page),
			});
			const played = tracks.filter((track) => !isPlaying(track));
			plays.push(...played.flatMap((track) => mapLastfmTrack(track) ?? []));
			if (played.length < PLAYS_PAGE) break;
		}
		return plays;
	},
	async library({ accountName }) {
		const answer = await lastfmGet<{
			topalbums?: {
				album?: {
					name?: string;
					playcount?: string;
					url?: string;
					artist?: { name?: string };
					image?: LastfmImage;
				}[];
			};
		}>("user.getTopAlbums", accountName, {
			period: "overall",
			limit: String(LIBRARY_LIMIT),
		});
		return asList(answer.topalbums?.album).flatMap((entry) =>
			entry.name && entry.artist?.name
				? [
						{
							externalId: `${entry.artist.name}/${entry.name}`.toLowerCase(),
							title: entry.name,
							artistName: entry.artist.name,
							coverUrl: cover(entry.image),
							url: httpsUrl(entry.url),
							playCount: Number(entry.playcount) || null,
							addedAt: null,
							albumMbid: null,
						},
					]
				: [],
		);
	},
	async recent({ accountName }) {
		const tracks = await readTracks(accountName, RECENT_LIMIT);
		return tracks
			.filter((track) => !isPlaying(track))
			.flatMap((track) => mapLastfmTrack(track) ?? []);
	},
	async playing({ accountName }) {
		const current = (await readTracks(accountName, 1)).find(isPlaying);
		const track = current ? mapLastfmTrack(current) : null;
		return track && { ...track, isPlaying: true };
	},
};
