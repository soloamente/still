import { BoundedTtlCache } from "../bounded-ttl-cache";
import { cachedRead, cacheRedis } from "../redis-cache";
import {
	type ArtistPhoto,
	isLogoFile,
	LOGO_WIDTH,
	readFiles,
	toArtistPhoto,
} from "./music-artist-about";
import { requestJson } from "./music-sources";

/**
 * An album's name as drawn on its cover. Wikidata has about a thousand, so one
 * slow question a week lists them all and album pages never wait for it.
 */

type SparqlAnswer = {
	results?: {
		bindings?: { album?: { value?: string }; file?: { value?: string } }[];
	};
};

const LIST_TTL_SEC = 7 * 24 * 60 * 60;
const LOGO_TTL_SEC = 30 * 24 * 60 * 60;
const LIST_TIMEOUT_MS = 60_000;
const RETRY_LIST_MS = 10 * 60_000;
const PAGE_WAIT_MS = 1_200;
const QUERY =
	"SELECT ?album ?file WHERE { ?item wdt:P436 ?album; wdt:P154 ?file }";

export function toLogoFiles(answer: SparqlAnswer): Record<string, string> {
	return Object.fromEntries(
		(answer.results?.bindings ?? []).flatMap(({ album, file }) => {
			const name = decodeURIComponent(
				file?.value?.split("/Special:FilePath/")[1] ?? "",
			);
			return album?.value && isLogoFile(name) ? [[album.value, name]] : [];
		}),
	);
}

let files: Record<string, string> | null = null;
let filesUntil = 0;
let loading: Promise<Record<string, string>> | null = null;

function listFiles(): Promise<Record<string, string>> {
	if (files && Date.now() < filesUntil) return Promise.resolve(files);
	loading ??= (async () => {
		try {
			files = await cachedRead(
				await cacheRedis(),
				"sense:music:album-logo-files:v1",
				LIST_TTL_SEC,
				async () =>
					toLogoFiles(
						(await requestJson(
							`https://query.wikidata.org/sparql?${new URLSearchParams({ query: QUERY, format: "json" })}`,
							{ signal: AbortSignal.timeout(LIST_TIMEOUT_MS) },
						)) as SparqlAnswer,
					),
			);
			filesUntil = Date.now() + LIST_TTL_SEC * 1000;
		} catch (error) {
			console.warn("[music] album logos unavailable", error);
			files ??= {};
			filesUntil = Date.now() + RETRY_LIST_MS;
		}
		return files;
	})().finally(() => {
		loading = null;
	});
	return loading;
}

const memory = new BoundedTtlCache<ArtistPhoto>(60 * 60_000, 300);

async function loadAlbumLogo(id: string): Promise<ArtistPhoto | null> {
	const file = (await listFiles())[id];
	if (!file) return null;
	const known = memory.get(id);
	if (known) return known;
	const { logo } = await cachedRead(
		await cacheRedis(),
		`sense:music:album-logo:v1:${id}`,
		LOGO_TTL_SEC,
		async () => ({
			logo: toArtistPhoto(
				(await readFiles(LOGO_WIDTH, { titles: `File:${file}` }))[0],
			),
		}),
	);
	if (logo) memory.set(id, logo);
	return logo;
}

/** Null when there is none, or when it isn't here in time for the page. */
export async function albumLogoInTime(id: string): Promise<ArtistPhoto | null> {
	return Promise.race([
		loadAlbumLogo(id).catch((error: unknown) => {
			console.warn("[music] album logo unavailable", error);
			return null;
		}),
		new Promise<null>((resolve) => setTimeout(resolve, PAGE_WAIT_MS, null)),
	]);
}
