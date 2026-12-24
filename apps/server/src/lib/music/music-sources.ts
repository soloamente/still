import { env } from "@still/env/server";

/**
 * MusicBrainz and ListenBrainz over HTTP. Both ask for a named client, and
 * MusicBrainz allows one request per second and often answers 503 when busy.
 */
const USER_AGENT = env.MUSICBRAINZ_USER_AGENT ?? "SenseCatalogue/1.0";
const TIMEOUT_MS = 12_000;
const MB_GAP_MS = 1_050;
const MB_TRIES = 4;
/** Past this wait a request is refused, so a crawler can't fill the queue. */
const MB_MAX_QUEUE_MS = 15_000;

export class MusicSourceError extends Error {
	constructor(
		message: string,
		readonly status: number | null,
	) {
		super(message);
		this.name = "MusicSourceError";
	}
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function requestJson(
	url: string,
	init: RequestInit = {},
): Promise<unknown> {
	let response: Response;
	try {
		response = await fetch(url, {
			...init,
			headers: {
				Accept: "application/json",
				"User-Agent": USER_AGENT,
				...init.headers,
			},
			signal: init.signal ?? AbortSignal.timeout(TIMEOUT_MS),
		});
	} catch (error) {
		throw new MusicSourceError(
			error instanceof Error ? error.message : "request failed",
			null,
		);
	}
	if (!response.ok) {
		throw new MusicSourceError(
			`${new URL(url).host} ${response.status}`,
			response.status,
		);
	}
	return response.json();
}

/** When the next MusicBrainz request may start; each caller books the next slot. */
let nextMbSlot = 0;

async function takeMbSlot(): Promise<void> {
	const now = Date.now();
	const at = Math.max(now, nextMbSlot);
	if (at - now > MB_MAX_QUEUE_MS) {
		throw new MusicSourceError("MusicBrainz queue is full", 503);
	}
	nextMbSlot = at + MB_GAP_MS;
	if (at > now) await wait(at - now);
}

/** Null when MusicBrainz has no such record. */
export async function musicBrainz<T>(
	path: string,
	params: Record<string, string>,
): Promise<T | null> {
	const query = new URLSearchParams({ ...params, fmt: "json" });
	const url = `https://musicbrainz.org/ws/2/${path}?${query}`;
	for (let attempt = 1; ; attempt += 1) {
		await takeMbSlot();
		try {
			return (await requestJson(url)) as T;
		} catch (error) {
			if (!(error instanceof MusicSourceError)) throw error;
			if (error.status === 404) return null;
			const isTemporary =
				error.status == null || error.status === 429 || error.status >= 500;
			if (!isTemporary || attempt >= MB_TRIES) throw error;
		}
	}
}

export async function listenBrainz<T>(
	path: string,
	params: Record<string, string> = {},
	init: { body?: unknown; token?: string } = {},
): Promise<T> {
	const query = new URLSearchParams(params).toString();
	return (await requestJson(
		`https://api.listenbrainz.org/1/${path}${query ? `?${query}` : ""}`,
		{
			...(init.body === undefined
				? {}
				: { method: "POST", body: JSON.stringify(init.body) }),
			headers: {
				...(init.body === undefined
					? {}
					: { "Content-Type": "application/json" }),
				...(init.token ? { Authorization: `Token ${init.token}` } : {}),
			},
		},
	)) as T;
}

const COUNT_FIELD = {
	"release-group": "release_group_mbid",
	recording: "recording_mbid",
	artist: "artist_mbid",
} as const;
const COUNT_CHUNK = 1000;

export type Popularity = { listens: number; listeners: number };

/** How much each id is played. Missing or failed lookups count as nothing known. */
export async function fetchPopularity(
	kind: keyof typeof COUNT_FIELD,
	mbids: readonly string[],
): Promise<Map<string, Popularity>> {
	const field = COUNT_FIELD[kind];
	const chunks: string[][] = [];
	for (let i = 0; i < mbids.length; i += COUNT_CHUNK) {
		chunks.push(mbids.slice(i, i + COUNT_CHUNK));
	}
	try {
		const answers = await Promise.all(
			chunks.map((chunk) =>
				listenBrainz<Record<string, unknown>[]>(
					`popularity/${kind}`,
					{},
					{ body: { [`${field}s`]: chunk } },
				),
			),
		);
		return new Map(
			answers.flat().flatMap((row) =>
				typeof row.total_listen_count === "number"
					? [
							[
								String(row[field]),
								{
									listens: row.total_listen_count,
									listeners: Number(row.total_user_count) || 0,
								},
							] as const,
						]
					: [],
			),
		);
	} catch (error) {
		console.warn("[music] listen counts unavailable", error);
		return new Map();
	}
}

export async function fetchListenCounts(
	kind: keyof typeof COUNT_FIELD,
	mbids: readonly string[],
): Promise<Map<string, number>> {
	const popularity = await fetchPopularity(kind, mbids);
	return new Map([...popularity].map(([id, { listens }]) => [id, listens]));
}

/** Genre tags per artist, for albums too new to have their own. */
export async function fetchArtistTags(
	mbids: readonly string[],
): Promise<Map<string, LbTag[]>> {
	const tags = new Map<string, LbTag[]>();
	// One after another: this runs right after the popularity and album lookups.
	for (let i = 0; i < mbids.length; i += LB_METADATA_CHUNK) {
		try {
			const rows = await listenBrainz<
				({ artist_mbid?: string; tag?: { artist?: LbTag[] } } | null)[]
			>("metadata/artist/", {
				artist_mbids: mbids.slice(i, i + LB_METADATA_CHUNK).join(","),
				inc: "tag",
			});
			for (const row of rows) {
				if (row?.artist_mbid) tags.set(row.artist_mbid, row.tag?.artist ?? []);
			}
		} catch (error) {
			console.warn("[music] artist genres unavailable", error);
		}
	}
	return tags;
}

type LbTag = { tag?: string; count?: number; genre_mbid?: string };

export type LbAlbumMetadata = {
	artist?: {
		name?: string;
		artists?: { artist_mbid?: string; name?: string; join_phrase?: string }[];
	};
	release_group?: {
		name?: string;
		date?: string;
		type?: string;
		caa_id?: number | null;
		caa_release_mbid?: string | null;
	};
	tag?: { artist?: LbTag[]; release_group?: LbTag[] };
};

const LB_METADATA_CHUNK = 50;

/** Album basics and genres, keyed by album id. */
export async function fetchAlbumMetadata(
	mbids: readonly string[],
): Promise<Map<string, LbAlbumMetadata>> {
	const chunks: string[][] = [];
	for (let i = 0; i < mbids.length; i += LB_METADATA_CHUNK) {
		chunks.push(mbids.slice(i, i + LB_METADATA_CHUNK));
	}
	const answers = await Promise.all(
		chunks.map((chunk) =>
			listenBrainz<Record<string, LbAlbumMetadata>>("metadata/release_group/", {
				release_group_mbids: chunk.join(","),
				inc: "artist tag release",
			}),
		),
	);
	return new Map(answers.flatMap((answer) => Object.entries(answer)));
}
