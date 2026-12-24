import { sign } from "node:crypto";
import { env } from "@still/env/server";
import { MusicSourceError } from "./music-sources";
import {
	httpsUrl,
	LIBRARY_LIMIT,
	type ProviderReader,
	ReconnectNeededError,
} from "./provider-types";

const TOKEN_LIFE_SEC = 12 * 60 * 60;
const PAGE = 100;

export function isAppleMusicConfigured(): boolean {
	return Boolean(
		env.APPLE_MUSIC_TEAM_ID &&
			env.APPLE_MUSIC_KEY_ID &&
			env.APPLE_MUSIC_PRIVATE_KEY,
	);
}

/**
 * Developer token Apple needs on every call. The browser gets one too, locked
 * to our site by `origin`, because Apple's sign-in runs there.
 */
export function createAppleDeveloperToken(input: {
	teamId: string;
	keyId: string;
	privateKey: string;
	origin?: string;
	now?: number;
}): string {
	const issuedAt = Math.floor((input.now ?? Date.now()) / 1000);
	const encode = (value: unknown) =>
		Buffer.from(JSON.stringify(value)).toString("base64url");
	const unsigned = `${encode({ alg: "ES256", kid: input.keyId })}.${encode({
		iss: input.teamId,
		iat: issuedAt,
		exp: issuedAt + TOKEN_LIFE_SEC,
		...(input.origin ? { origin: [input.origin] } : {}),
	})}`;
	const signature = sign("sha256", Buffer.from(unsigned), {
		key: input.privateKey.replace(/\\n/g, "\n"),
		dsaEncoding: "ieee-p1363",
	});
	return `${unsigned}.${signature.toString("base64url")}`;
}

export function appleDeveloperToken(origin?: string): string {
	return createAppleDeveloperToken({
		teamId: env.APPLE_MUSIC_TEAM_ID ?? "",
		keyId: env.APPLE_MUSIC_KEY_ID ?? "",
		privateKey: env.APPLE_MUSIC_PRIVATE_KEY ?? "",
		origin,
	});
}

type AppleItem = {
	id?: string;
	attributes?: {
		name?: string;
		artistName?: string;
		albumName?: string;
		url?: string;
		dateAdded?: string;
		artwork?: { url?: string };
	};
};

function artworkUrl(item: AppleItem): string | null {
	return httpsUrl(
		item.attributes?.artwork?.url?.replace("{w}", "600").replace("{h}", "600"),
	);
}

async function appleGet(
	path: string,
	params: Record<string, string>,
	userToken: string,
): Promise<{ data: AppleItem[]; next: string | null }> {
	const response = await fetch(
		`https://api.music.apple.com/v1/${path}?${new URLSearchParams(params)}`,
		{
			headers: {
				Authorization: `Bearer ${appleDeveloperToken()}`,
				"Music-User-Token": userToken,
			},
			signal: AbortSignal.timeout(12_000),
		},
	);
	// 401 is our own key; 403 is the person's session or missing subscription.
	if (response.status === 403) throw new ReconnectNeededError("apple");
	if (!response.ok)
		throw new MusicSourceError(`apple ${response.status}`, response.status);
	const body = (await response.json()) as { data?: AppleItem[]; next?: string };
	return { data: body.data ?? [], next: body.next ?? null };
}

export const appleReader: ProviderReader = {
	async library({ accessToken }) {
		const items: AppleItem[] = [];
		for (let offset = 0; offset < LIBRARY_LIMIT; offset += PAGE) {
			const page = await appleGet(
				"me/library/albums",
				{ limit: String(PAGE), offset: String(offset) },
				accessToken,
			);
			items.push(...page.data);
			if (!page.next) break;
		}
		return items.flatMap((item) =>
			item.id && item.attributes?.name
				? [
						{
							externalId: item.id,
							title: item.attributes.name,
							artistName: item.attributes.artistName ?? "",
							coverUrl: artworkUrl(item),
							url: httpsUrl(item.attributes.url),
							playCount: null,
							addedAt: item.attributes.dateAdded
								? new Date(item.attributes.dateAdded)
								: null,
							albumMbid: null,
						},
					]
				: [],
		);
	},
	async recent({ accessToken }) {
		// Apple gives 30 at most, newest first, without times.
		const page = await appleGet(
			"me/recent/played/tracks",
			{ limit: "30" },
			accessToken,
		);
		return page.data.flatMap((item) =>
			item.attributes?.name
				? [
						{
							title: item.attributes.name,
							artistName: item.attributes.artistName ?? "",
							albumTitle: item.attributes.albumName ?? null,
							coverUrl: artworkUrl(item),
							url: httpsUrl(item.attributes.url),
							playedAt: null,
							albumMbid: null,
						},
					]
				: [],
		);
	},
};
