import { coverUrlFromArchive, isMbid } from "./music-map";
import { listenBrainz } from "./music-sources";
import {
	LIBRARY_LIMIT,
	type ProviderListen,
	type ProviderReader,
	RECENT_LIMIT,
} from "./provider-types";

/** Null when the token is wrong. It is used once here and never stored. */
export async function readListenBrainzAccount(
	token: string,
): Promise<string | null> {
	const answer = await listenBrainz<{ valid?: boolean; user_name?: string }>(
		"validate-token",
		{},
		{ token },
	);
	return answer.valid && answer.user_name ? answer.user_name : null;
}

type LbListen = {
	listened_at?: number;
	track_metadata?: {
		track_name?: string;
		artist_name?: string;
		release_name?: string;
		mbid_mapping?: {
			release_group_mbid?: string;
			caa_id?: number;
			caa_release_mbid?: string;
		} | null;
	};
};

export function mapLbListen(listen: LbListen): ProviderListen | null {
	const track = listen.track_metadata;
	if (!track?.track_name) return null;
	const mapping = track.mbid_mapping;
	return {
		title: track.track_name,
		artistName: track.artist_name ?? "",
		albumTitle: track.release_name ?? null,
		coverUrl: coverUrlFromArchive(mapping?.caa_release_mbid, mapping?.caa_id),
		url: null,
		playedAt: listen.listened_at ? new Date(listen.listened_at * 1000) : null,
		albumMbid: isMbid(mapping?.release_group_mbid)
			? mapping.release_group_mbid
			: null,
	};
}

const userPath = (name: string, rest: string) =>
	`user/${encodeURIComponent(name)}/${rest}`;

/** The most ListenBrainz sends at once, and how many times to ask. */
const PLAYS_PAGE = 1_000;
const PLAYS_PAGES = 3;

export const listenBrainzReader: ProviderReader = {
	async plays(accountName, since) {
		const plays: ProviderListen[] = [];
		let before: number | null = null;
		for (let page = 0; page < PLAYS_PAGES; page += 1) {
			const answer: { payload?: { listens?: LbListen[] } } = await listenBrainz(
				userPath(accountName, "listens"),
				{
					count: String(PLAYS_PAGE),
					...(before ? { max_ts: String(before) } : {}),
				},
			);
			const listens = answer.payload?.listens ?? [];
			plays.push(...listens.flatMap((listen) => mapLbListen(listen) ?? []));
			before = listens.at(-1)?.listened_at ?? null;
			if (!before || before * 1000 < since.getTime()) break;
		}
		return plays.filter(({ playedAt }) => playedAt && playedAt >= since);
	},
	async library({ accountName }) {
		const answer = await listenBrainz<{
			payload?: {
				release_groups?: {
					release_group_mbid?: string | null;
					release_group_name?: string;
					artist_name?: string;
					listen_count?: number;
					caa_id?: number | null;
					caa_release_mbid?: string | null;
				}[];
			};
		} | null>(`stats/user/${encodeURIComponent(accountName)}/release-groups`, {
			range: "all_time",
			count: String(LIBRARY_LIMIT),
		}).catch((error: unknown) => {
			// 204: ListenBrainz hasn't counted a new account yet.
			if (error instanceof SyntaxError) return null;
			throw error;
		});
		return (answer?.payload?.release_groups ?? []).flatMap((row) =>
			row.release_group_name
				? [
						{
							externalId:
								row.release_group_mbid ??
								`${row.artist_name}/${row.release_group_name}`.toLowerCase(),
							title: row.release_group_name,
							artistName: row.artist_name ?? "",
							coverUrl: coverUrlFromArchive(row.caa_release_mbid, row.caa_id),
							url: null,
							playCount: row.listen_count ?? null,
							addedAt: null,
							albumMbid: isMbid(row.release_group_mbid)
								? row.release_group_mbid
								: null,
						},
					]
				: [],
		);
	},
	async recent({ accountName }) {
		const answer = await listenBrainz<{ payload?: { listens?: LbListen[] } }>(
			userPath(accountName, "listens"),
			{ count: String(RECENT_LIMIT) },
		);
		return (answer.payload?.listens ?? []).flatMap(
			(listen) => mapLbListen(listen) ?? [],
		);
	},
	async playing({ accountName }) {
		const answer = await listenBrainz<{ payload?: { listens?: LbListen[] } }>(
			userPath(accountName, "playing-now"),
		);
		const current = answer.payload?.listens?.[0];
		const track = current ? mapLbListen(current) : null;
		return track && { ...track, isPlaying: true };
	},
};
