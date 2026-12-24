import { BoundedTtlCache } from "../bounded-ttl-cache";
import { cachedRead, cacheRedis } from "../redis-cache";
import { readAppleRelease, rememberAppleArtist } from "./music-apple-releases";
import {
	type ArtistDetail,
	albumCardsOf,
	loadArtistDetail,
	type MbArtistGroup,
} from "./music-artist";
import { isExplicitRow } from "./music-explicit";
import {
	type AlbumCard,
	artistCreditName,
	isMbid,
	type MbArtistCredit,
	mapArtistCredit,
	normalizeTitle,
} from "./music-map";
import { type ItunesRow, itunes } from "./music-previews";
import { musicBrainz } from "./music-sources";

/**
 * Everything an artist put out. MusicBrainz comes first, because its ids are
 * the ones used here, and Apple Music fills in what nobody has added there yet: often
 * the singles and EPs, and most of what is new.
 */

/** An album of theirs. Ones that only Apple has get an `apple-123` id. */
export type ReleaseCard = AlbumCard;

/** Apple's clip of a music video, about 30 seconds. Streamed, never stored. */
export type ArtistVideo = {
	id: string;
	title: string;
	artistName: string;
	year: number | null;
	imageUrl: string | null;
	clipUrl: string;
	isExplicit: boolean;
	/** The whole video on Apple Music. */
	url: string;
};

export type ArtistCatalogue = {
	latest: ReleaseCard | null;
	albums: ReleaseCard[];
	/** Singles and EPs. */
	singles: ReleaseCard[];
	live: ReleaseCard[];
	/** Compilations, soundtracks, remixes and the like. */
	other: ReleaseCard[];
	appearsOn: ReleaseCard[];
	videos: ArtistVideo[];
};

type Shelf = "albums" | "singles" | "live" | "other";
type Placed = { shelf: Shelf; card: ReleaseCard };

type MbCreditedGroup = MbArtistGroup & { "artist-credit"?: MbArtistCredit[] };
type MbRelease = {
	"artist-credit"?: MbArtistCredit[];
	"release-group"?: MbArtistGroup;
};

const PAGE = 100;
const PAGES_MAX = 4;
const APPEARANCES_MAX = 60;
const APPLE_MAX = "200";
/** Artists of the same name whose albums are compared. */
const NAMESAKES_MAX = 2;
const TTL_SEC = 24 * 60 * 60;
const memory = new BoundedTtlCache<ArtistCatalogue>(60 * 60_000, 200);

/** A name that is the same for every edition of a release. */
export function releaseKey(title: string): string {
	const plain = title
		.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/\s[-–—]\s(single|ep)$/u, "")
		.replace(
			/[([][^)\]]*\b(feat|ft|featuring|with|deluxe|expanded|remaster(ed)?|edition|version|bonus|anniversary|explicit)\b[^)\]]*[)\]]/gu,
			" ",
		)
		.replace(/&/g, " and ")
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim();
	return plain || title.toLowerCase();
}

const isLiveTitle = (title: string): boolean =>
	/[([][^)\]]*\blive\b|\blive (at|in|from|on)\b|[-–—] live\b/i.test(title);

/** Null for kinds that are not music, like audiobooks. */
export function shelfOf(
	type: string | null | undefined,
	secondary: readonly string[],
): Shelf | null {
	if (secondary.some((kind) => /audio|spoken|interview/i.test(kind))) {
		return null;
	}
	if (secondary.includes("Live")) return "live";
	if (type === "Single" || type === "EP") return "singles";
	return secondary.every((kind) => kind === "Mixtape/Street")
		? "albums"
		: "other";
}

const isLatin = (text: string): boolean =>
	!/[^\p{Script=Latin}\P{L}]/u.test(text);

/** Whether two cards are one release. A single and its album share a name. */
export function isSameRelease(a: ReleaseCard, b: ReleaseCard): boolean {
	if ((a.type === "Single") !== (b.type === "Single")) return false;
	if (releaseKey(a.title) === releaseKey(b.title)) return true;
	// The same record under its Japanese name on one side and a Latin one on the other.
	return (
		a.releaseDate?.length === 10 &&
		a.releaseDate === b.releaseDate &&
		isLatin(a.title) !== isLatin(b.title)
	);
}

/** Adds what `known` misses, and gives it the covers and dates it lacks. */
export function mergeReleases(
	known: readonly Placed[],
	found: readonly Placed[],
): Placed[] {
	const merged = [...known];
	for (const entry of found) {
		const at = merged.findIndex(({ card }) => isSameRelease(card, entry.card));
		const same = merged[at];
		if (!same) {
			merged.push(entry);
			continue;
		}
		merged[at] = {
			...same,
			card: {
				...same.card,
				coverUrl: same.card.coverUrl ?? entry.card.coverUrl,
				releaseDate: same.card.releaseDate ?? entry.card.releaseDate,
			},
		};
	}
	return merged;
}

/** Whether the artist is one of the names a release is by, not only a guest. */
export function isCredited(credit: string, name: string): boolean {
	const own = normalizeTitle(name) || name.toLowerCase();
	return [credit, ...credit.split(/\s*,\s*|\s+(?:&|×|x|and|with)\s+/iu)].some(
		(part) => (normalizeTitle(part) || part.toLowerCase()) === own,
	);
}

const sized = (url: string | undefined, size: string): string | null =>
	url?.replace(/\/\d+x\d+bb(\.\w+)$/, `/${size}bb$1`) ?? null;

/** Apple's rows as their own releases, the ones they appear on, and videos. */
export function readAppleRows(
	rows: readonly ItunesRow[],
	artist: Pick<ArtistDetail, "id" | "name">,
	appleId: number,
): { own: Placed[]; appearsOn: Placed[]; videos: ArtistVideo[] } {
	const own: Placed[] = [];
	const appearsOn: Placed[] = [];
	const videos = new Map<string, ArtistVideo>();
	for (const row of rows) {
		const artistName = row.artistName ?? artist.name;
		if (row.kind === "music-video") {
			const title = row.trackName ?? "";
			const key = releaseKey(title);
			if (!title || !row.previewUrl || !row.trackViewUrl || videos.has(key)) {
				continue;
			}
			videos.set(key, {
				id: String(row.trackId),
				title,
				artistName,
				year: Number(row.releaseDate?.slice(0, 4)) || null,
				imageUrl: sized(row.artworkUrl100, "640x640"),
				clipUrl: row.previewUrl,
				isExplicit: isExplicitRow(row),
				url: row.trackViewUrl,
			});
			continue;
		}
		const release = readAppleRelease(row);
		if (!release) continue;
		const { url: _url, ...known } = release;
		const card: ReleaseCard = {
			...known,
			artistId: row.artistId === appleId ? artist.id : null,
			genres: [],
			listenCount: null,
		};
		const isOwn =
			row.artistId === appleId || isCredited(artistName, artist.name);
		const kinds = isLiveTitle(card.title)
			? ["Live"]
			: /\b(best of|greatest hits|soundtrack)\b/i.test(card.title)
				? ["Compilation"]
				: [];
		(isOwn ? own : appearsOn).push({
			shelf: shelfOf(card.type, kinds) ?? "other",
			card,
		});
	}
	return {
		own,
		appearsOn,
		videos: [...videos.values()].sort((a, b) => (b.year ?? 0) - (a.year ?? 0)),
	};
}

const newestFirst = (a: ReleaseCard, b: ReleaseCard): number =>
	(b.releaseDate ?? "").localeCompare(a.releaseDate ?? "");

/** The newest one that is out. A compilation of old songs is not news. */
export function pickLatest(
	releases: readonly Placed[],
	today: string,
): ReleaseCard | null {
	return (
		releases
			.filter(
				({ shelf, card }) =>
					shelf !== "other" && card.releaseDate && card.releaseDate <= today,
			)
			.map(({ card }) => card)
			.sort(newestFirst)[0] ?? null
	);
}

async function placed(
	groups: readonly MbCreditedGroup[],
	fallback: { name: string; id: string | null },
): Promise<Placed[]> {
	const cards = await albumCardsOf(groups, fallback);
	return groups.flatMap((group, index) => {
		const card = cards[index];
		const shelf = shelfOf(
			group["primary-type"],
			group["secondary-types"] ?? [],
		);
		const credit = mapArtistCredit(group["artist-credit"]);
		return card && shelf
			? [
					{
						shelf,
						card: {
							...card,
							artistName: artistCreditName(credit) || card.artistName,
							artistId: credit[0]?.mbid ?? card.artistId,
						},
					},
				]
			: [];
	});
}

const isListed = (group: MbArtistGroup | undefined): group is MbArtistGroup =>
	Boolean(group && isMbid(group.id) && group.title);

/** Their own releases. Ones that only came out as bootlegs are left out. */
async function readOwn(artist: ArtistDetail): Promise<Placed[]> {
	const groups: MbCreditedGroup[] = [];
	for (let page = 0; page < PAGES_MAX; page += 1) {
		const answer = await musicBrainz<{
			"release-group-count"?: number;
			"release-groups"?: MbCreditedGroup[];
		}>("release-group", {
			artist: artist.id,
			type: "album|ep|single",
			"release-group-status": "website-default",
			inc: "artist-credits",
			limit: String(PAGE),
			offset: String(page * PAGE),
		});
		groups.push(...(answer?.["release-groups"] ?? []));
		if ((page + 1) * PAGE >= (answer?.["release-group-count"] ?? 0)) break;
	}
	return placed(groups.filter(isListed), { name: artist.name, id: artist.id });
}

/** Other people's releases with a song they are on. */
async function readAppearances(artist: ArtistDetail): Promise<Placed[]> {
	const answer = await musicBrainz<{ releases?: MbRelease[] }>("release", {
		track_artist: artist.id,
		status: "official",
		inc: "release-groups+artist-credits",
		limit: String(PAGE),
	});
	const groups = new Map<string, MbCreditedGroup>();
	for (const release of answer?.releases ?? []) {
		const group = release["release-group"];
		const kinds = group?.["secondary-types"] ?? [];
		const credit = release["artist-credit"];
		const isCollection =
			kinds.includes("DJ-mix") ||
			(kinds.includes("Compilation") &&
				artistCreditName(mapArtistCredit(credit)) === "Various Artists");
		if (!isListed(group) || isCollection || groups.has(String(group.id))) {
			continue;
		}
		groups.set(String(group.id), { ...group, "artist-credit": credit });
	}
	return placed([...groups.values()], { name: "Various Artists", id: null });
}

/** Their Apple Music id, from a link on MusicBrainz. */
export function appleArtistFromLinks(links: readonly string[]): number | null {
	for (const link of links) {
		const id = link.match(
			/^https:\/\/(?:music|itunes)\.apple\.com\/(?:[a-z]{2}\/)?artist\/(?:[^/?#]+\/)?(?:id)?(\d+)/,
		)?.[1];
		if (id) return Number(id);
	}
	return null;
}

const appleRows = (id: number): Promise<ItunesRow[]> =>
	itunes("lookup", {
		id: String(id),
		entity: "album,musicVideo",
		limit: APPLE_MAX,
	});

/**
 * Without a link the artist is searched by name, and only taken when a release
 * matches: many artists share a name.
 */
async function readApple(artist: ArtistDetail, known: readonly Placed[]) {
	const linked = appleArtistFromLinks(artist.links);
	if (linked) {
		await rememberAppleArtist(linked, artist.id);
		return readAppleRows(await appleRows(linked), artist, linked);
	}
	const candidates = (
		await itunes("search", {
			term: artist.name,
			entity: "musicArtist",
			limit: "10",
		})
	).filter(
		(row) => row.artistId && isCredited(row.artistName ?? "", artist.name),
	);
	for (const { artistId } of candidates.slice(0, NAMESAKES_MAX)) {
		if (!artistId) continue;
		const found = readAppleRows(await appleRows(artistId), artist, artistId);
		const isThem = found.own.some(({ card }) =>
			known.some((entry) => isSameRelease(entry.card, card)),
		);
		if (isThem) {
			await rememberAppleArtist(artistId, artist.id);
			return found;
		}
	}
	return { own: [], appearsOn: [], videos: [] };
}

/** Shown when one source is down, but never kept. */
class PartialCatalogue extends Error {
	constructor(readonly catalogue: ArtistCatalogue) {
		super("only part of the artist's releases was found");
	}
}

/** What the artist's page already knows, for when MusicBrainz is busy. */
const knownReleases = (artist: ArtistDetail): Placed[] => [
	...artist.albums.map((card): Placed => ({ shelf: "albums", card })),
	...artist.eps.map((card): Placed => ({ shelf: "singles", card })),
	...artist.other.map((card): Placed => ({ shelf: "other", card })),
];

async function readCatalogue(id: string): Promise<ArtistCatalogue | null> {
	const artist = await loadArtistDetail(id);
	if (!artist) return null;
	const [own, appearances, apple] = await Promise.allSettled([
		readOwn(artist),
		readAppearances(artist),
		readApple(artist, knownReleases(artist)),
	]);
	const releases = mergeReleases(
		own.status === "fulfilled" ? own.value : knownReleases(artist),
		apple.status === "fulfilled" ? apple.value.own : [],
	);
	const guest = mergeReleases(
		appearances.status === "fulfilled" ? appearances.value : [],
		apple.status === "fulfilled" ? apple.value.appearsOn : [],
	).filter(({ card }) => !releases.some((entry) => entry.card.id === card.id));
	const shelf = (name: Shelf) =>
		releases
			.filter((entry) => entry.shelf === name)
			.map(({ card }) => card)
			.sort(newestFirst);
	const catalogue: ArtistCatalogue = {
		latest: pickLatest(releases, new Date().toISOString().slice(0, 10)),
		albums: shelf("albums"),
		singles: shelf("singles"),
		live: shelf("live"),
		other: shelf("other"),
		appearsOn: guest
			.map(({ card }) => card)
			.sort(newestFirst)
			.slice(0, APPEARANCES_MAX),
		videos: apple.status === "fulfilled" ? apple.value.videos : [],
	};
	for (const answer of [own, appearances, apple]) {
		if (answer.status === "rejected") {
			console.warn("[music] part of an artist's releases", answer.reason);
			throw new PartialCatalogue(catalogue);
		}
	}
	return catalogue;
}

const reading = new Map<string, Promise<ArtistCatalogue | null>>();

async function readKept(id: string): Promise<ArtistCatalogue | null> {
	const catalogue = await cachedRead(
		await cacheRedis(),
		`sense:music:artist-catalogue:v3:${id}`,
		TTL_SEC,
		() => readCatalogue(id),
	);
	if (catalogue) memory.set(id, catalogue);
	return catalogue;
}

/** Null for an unknown artist. */
export async function loadArtistCatalogue(
	id: string,
): Promise<ArtistCatalogue | null> {
	const known = memory.get(id) ?? reading.get(id);
	if (known) return known;
	const request = readKept(id)
		.catch((error: unknown) => {
			if (error instanceof PartialCatalogue) return error.catalogue;
			throw error;
		})
		.finally(() => reading.delete(id));
	reading.set(id, request);
	return request;
}
