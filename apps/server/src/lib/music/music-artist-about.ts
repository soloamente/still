import { BoundedTtlCache } from "../bounded-ttl-cache";
import { cachedRead, cacheRedis } from "../redis-cache";
import { loadArtistDetail } from "./music-artist";
import { MusicSourceError, requestJson } from "./music-sources";

/**
 * Who an artist is: a photo and a banner from Wikimedia Commons and a few lines
 * from Wikipedia. MusicBrainz links the artist to Wikidata, so a namesake never
 * gets in. All of it is free to use when its author and licence are shown.
 */

export type ArtistPhoto = {
	url: string;
	/** The photo's own page, where its licence is. */
	pageUrl: string;
	author: string | null;
	license: string | null;
};

export type ArtistAbout = {
	photo: ArtistPhoto | null;
	banner: ArtistPhoto | null;
	/** Their name as a logo or a signature. */
	logo: ArtistPhoto | null;
	bio: { text: string; url: string } | null;
};

type CommonsFile = {
	title?: string;
	index?: number;
	imageinfo?: {
		width?: number;
		height?: number;
		thumburl?: string;
		descriptionurl?: string;
		extmetadata?: Record<string, { value?: string } | undefined>;
	}[];
};

const NOTHING: ArtistAbout = {
	photo: null,
	banner: null,
	logo: null,
	bio: null,
};
const ABOUT_TTL_SEC = 14 * 24 * 60 * 60;
/** Widths Wikimedia keeps ready-made. */
const PHOTO_WIDTH = 500;
export const LOGO_WIDTH = 500;
const BANNER_WIDTH = 1920;
const BANNER_MIN_WIDTH = 1600;
const GAP_MS = 250;
const RETRY_MS = 2_500;
const TRIES = 3;
/** How long the page waits before it is sent without the photo. */
const PAGE_WAIT_MS = 2_500;
const memory = new BoundedTtlCache<ArtistAbout>(60 * 60_000, 200);

const plainText = (html: string | undefined): string | null =>
	html
		?.replace(/<[^>]*>/g, "")
		.replace(/&amp;/g, "&")
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;/g, "'")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, 80) || null;

/** Commons adds its own tracking to every address. */
function withoutQuery(address: string): string {
	const url = new URL(address);
	return `${url.origin}${url.pathname}`;
}

export function toArtistPhoto(
	file: CommonsFile | undefined,
): ArtistPhoto | null {
	const info = file?.imageinfo?.[0];
	if (!info?.thumburl || !info.descriptionurl) return null;
	return {
		url: withoutQuery(info.thumburl),
		pageUrl: withoutQuery(info.descriptionurl),
		author: plainText(info.extmetadata?.Artist?.value),
		license: plainText(info.extmetadata?.LicenseShortName?.value),
	};
}

const ON_STAGE = /\b(concert|tour|live|festival|stage|perform\w*|gig)\b/i;
const NOT_THEM = /\b(wax|statue|mural|poster|logo|signature|star|guests?)\b/i;

/** A wide photo of the artist on stage. Anything less sure is left out. */
export function pickBanner(
	files: readonly CommonsFile[],
): CommonsFile | undefined {
	return files
		.filter(({ title = "", imageinfo }) => {
			const { width = 0, height = 1 } = imageinfo?.[0] ?? {};
			const ratio = width / height;
			return (
				/\.jpe?g$/i.test(title) &&
				ON_STAGE.test(title) &&
				!NOT_THEM.test(title) &&
				width >= BANNER_MIN_WIDTH &&
				ratio >= 1.3 &&
				ratio <= 2.4
			);
		})
		.sort((a, b) => (a.index ?? 0) - (b.index ?? 0))[0];
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Wikimedia answers 429 to a burst, so requests start a moment apart. */
let nextSlot = 0;

async function wikimedia(url: string): Promise<unknown> {
	for (let attempt = 1; ; attempt += 1) {
		const now = Date.now();
		const at = Math.max(now, nextSlot);
		nextSlot = at + GAP_MS;
		await wait(at - now);
		try {
			return await requestJson(url);
		} catch (error) {
			const isBusy = error instanceof MusicSourceError && error.status === 429;
			if (!isBusy || attempt >= TRIES) throw error;
			await wait(RETRY_MS * attempt);
		}
	}
}

const api = (host: string, params: Record<string, string>) =>
	wikimedia(
		`https://${host}/w/api.php?${new URLSearchParams({ action: "query", format: "json", ...params })}`,
	);

export async function readFiles(
	width: number,
	params: Record<string, string>,
): Promise<CommonsFile[]> {
	const answer = (await api("commons.wikimedia.org", {
		prop: "imageinfo",
		iiprop: "url|size|extmetadata",
		iiextmetadatafilter: "Artist|LicenseShortName",
		iiurlwidth: String(width),
		...params,
	})) as { query?: { pages?: Record<string, CommonsFile> } };
	return Object.values(answer.query?.pages ?? {});
}

type WikidataEntity = {
	claims?: Record<
		string,
		| { rank?: string; mainsnak?: { datavalue?: { value?: unknown } } }[]
		| undefined
	>;
	sitelinks?: { enwiki?: { title?: string } };
};

/** Kinds that can have a see-through background. */
export const isLogoFile = (name: string): boolean =>
	/\.(svg|png|webp)$/i.test(name);

/** A logo first, else a signature, and the one in use now when there are several. */
export function pickLogo(claims: WikidataEntity["claims"]): string | null {
	for (const property of ["P154", "P109"]) {
		const files = (claims?.[property] ?? [])
			.filter(({ rank }) => rank !== "deprecated")
			.sort(
				(a, b) =>
					Number(b.rank === "preferred") - Number(a.rank === "preferred"),
			)
			.map(({ mainsnak }) => mainsnak?.datavalue?.value);
		const file = files.find(
			(value): value is string =>
				typeof value === "string" && isLogoFile(value),
		);
		if (file) return file;
	}
	return null;
}

async function readBio(title: string | undefined): Promise<ArtistAbout["bio"]> {
	if (!title) return null;
	const page = (await wikimedia(
		`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`,
	)) as {
		type?: string;
		extract?: string;
		content_urls?: { desktop?: { page?: string } };
	};
	const url = page.content_urls?.desktop?.page;
	return page.type === "standard" && page.extract && url
		? // Wikipedia drops sound clips from the text and leaves "Thom Yorke ;".
			{ text: page.extract.replace(/\s+([;,.])/g, "$1"), url }
		: null;
}

async function readAbout(id: string): Promise<ArtistAbout> {
	const item = (await loadArtistDetail(id))?.wikidataId;
	if (!item) return NOTHING;
	const answer = (await api("www.wikidata.org", {
		action: "wbgetentities",
		ids: item,
		props: "claims|sitelinks",
		sitefilter: "enwiki",
	})) as { entities?: Record<string, WikidataEntity> };
	const entity = answer.entities?.[item];
	const image = entity?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
	const logoFile = pickLogo(entity?.claims);
	const [photos, stage, bio, logos] = await Promise.allSettled([
		typeof image === "string"
			? readFiles(PHOTO_WIDTH, { titles: `File:${image}` })
			: [],
		readFiles(BANNER_WIDTH, {
			generator: "search",
			gsrsearch: `haswbstatement:P180=${item} filew:>${BANNER_MIN_WIDTH}`,
			gsrnamespace: "6",
			gsrlimit: "40",
		}),
		readBio(entity?.sitelinks?.enwiki?.title),
		logoFile ? readFiles(LOGO_WIDTH, { titles: `File:${logoFile}` }) : [],
	]);
	const about: ArtistAbout = {
		photo:
			photos.status === "fulfilled" ? toArtistPhoto(photos.value[0]) : null,
		banner:
			stage.status === "fulfilled"
				? toArtistPhoto(pickBanner(stage.value))
				: null,
		logo: logos.status === "fulfilled" ? toArtistPhoto(logos.value[0]) : null,
		bio: bio.status === "fulfilled" ? bio.value : null,
	};
	const failure = [photos, stage, bio, logos].find(
		(answer) => answer.status === "rejected",
	);
	if (failure?.status === "rejected") {
		if (!about.photo && !about.banner && !about.bio) throw failure.reason;
		console.warn("[music] part of an artist's page is missing", failure.reason);
		throw new PartialAbout(about);
	}
	return about;
}

/** Shown when one source is down, but never kept. */
class PartialAbout extends Error {
	constructor(readonly about: ArtistAbout) {
		super("only part of the artist was found");
	}
}

const reading = new Map<string, Promise<ArtistAbout>>();

async function readKept(id: string): Promise<ArtistAbout> {
	const about = await cachedRead(
		await cacheRedis(),
		`sense:music:artist-about:v3:${id}`,
		ABOUT_TTL_SEC,
		() => readAbout(id),
	);
	memory.set(id, about);
	return about;
}

/** Throws when Wikimedia can't be reached; an unknown artist has nothing. */
export async function loadArtistAbout(id: string): Promise<ArtistAbout> {
	const known = memory.get(id) ?? reading.get(id);
	if (known) return known;
	const request = readKept(id)
		.catch((error: unknown) => {
			if (error instanceof PartialAbout) return error.about;
			throw error;
		})
		.finally(() => reading.delete(id));
	reading.set(id, request);
	return request;
}

/** For the page itself: null when it isn't here in time, and is asked for later. */
export async function artistAboutInTime(
	id: string,
): Promise<ArtistAbout | null> {
	const about = loadArtistAbout(id).catch((error: unknown) => {
		console.warn("[music] artist's photo and bio unavailable", error);
		return null;
	});
	return Promise.race([about, wait(PAGE_WAIT_MS).then(() => null)]);
}
