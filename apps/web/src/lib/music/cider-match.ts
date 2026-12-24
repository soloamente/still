import { appleRows, field, text } from "./cider-parse";

/** One song or album in the person's own Apple Music store. */
export type AppleItem = {
	id: string;
	title: string;
	artistName: string;
	isExplicit?: boolean;
};

/** "Song (feat. X)" and "Song" are the same song. */
export function matchKey(title: string): string {
	const plain = title.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
	const short = plain.replace(/[([].*?[)\]]|\s-\s.*$|\bfeat\..*$/gu, "");
	const letters = (value: string) => value.replace(/[^\p{L}\p{N}]/gu, "");
	return letters(short) || letters(plain) || plain.trim();
}

/** The numbers in an Apple Music link: the album, and the song when it names one. */
export function appleIds(url: string | null | undefined): {
	albumId: string | null;
	songId: string | null;
} {
	return {
		albumId: url?.match(/\/album\/(?:[^/?#]+\/)?(?:id)?(\d+)/)?.[1] ?? null,
		songId: url?.match(/[?&]i=(\d+)/)?.[1] ?? null,
	};
}

function toItems(rows: unknown[]): AppleItem[] {
	return rows.flatMap((row) => {
		const id = text(field(row, "id"));
		const attributes = field(row, "attributes");
		const title = text(field(attributes, "name"));
		return id && title
			? [
					{
						id,
						title,
						artistName: text(field(attributes, "artistName")) ?? "",
						...(field(attributes, "contentRating") === "explicit"
							? { isExplicit: true }
							: {}),
					},
				]
			: [];
	});
}

/** The first thing a catalogue lookup found, with an album's songs in order. */
export function parseCatalogItem(
	body: unknown,
): (AppleItem & { tracks: AppleItem[] }) | null {
	const row = appleRows(body)[0];
	const item = toItems([row])[0];
	if (!item) return null;
	const tracks = field(field(row, "relationships"), "tracks");
	return { ...item, tracks: toItems(appleRows(tracks)) };
}

/** The search answer for one type, best match first. */
export function parseSearch(
	body: unknown,
	type: "songs" | "albums",
): AppleItem[] {
	const results = field(field(body, "data"), "results");
	return toItems(appleRows(field(results, type)));
}

export function findSame(
	items: readonly AppleItem[],
	wanted: { title: string; artistName: string },
): AppleItem | null {
	const title = matchKey(wanted.title);
	const artist = matchKey(wanted.artistName);
	const isArtist = (name: string) => {
		const key = matchKey(name);
		return key.includes(artist) || artist.includes(key);
	};
	const sameTitle = items.filter(
		(item) => matchKey(item.title) === title && isArtist(item.artistName),
	);
	const exact = wanted.title.trim().toLowerCase();
	return (
		sameTitle.find((item) => item.title.trim().toLowerCase() === exact) ??
		sameTitle[0] ??
		null
	);
}

type QueueSong = { id: string; title: string };

const sameText = (a: string, b: string) =>
	a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Where a song is in Cider's queue, looking from `from` on first. The id wins,
 * then the whole title: "Solo" and "Solo (Reprise)" have the same key.
 */
export function placeInCiderQueue(
	items: readonly QueueSong[],
	song: QueueSong,
	from: number,
): number {
	const key = matchKey(song.title);
	const tests: ((item: QueueSong) => boolean)[] = [
		(item) => item.id !== "" && item.id === song.id,
		(item) => sameText(item.title, song.title),
		(item) => matchKey(item.title) === key,
	];
	for (const isSong of tests) {
		const ahead = items.findIndex((item, at) => at >= from && isSong(item));
		if (ahead >= 0) return ahead;
	}
	return tests.reduce(
		(found, isSong) => (found >= 0 ? found : items.findIndex(isSong)),
		-1,
	);
}

/**
 * The moves that put `wanted` right after the playing song, in order. Songs
 * already played by then are skipped, and what else is in the queue comes later.
 */
export function planCiderMoves(
	items: readonly QueueSong[],
	position: number,
	wanted: readonly QueueSong[],
): { from: number; to: number }[] {
	const playing = items[position];
	const reached = playing ? placeInCiderQueue(wanted, playing, 0) : -1;
	let order = [...items];
	let to = position + 1;
	const moves: { from: number; to: number }[] = [];
	for (const song of wanted.slice(reached + 1)) {
		const from = placeInCiderQueue(order, song, to);
		const moved = order[from];
		if (from < to || !moved) continue;
		if (from > to) {
			moves.push({ from, to });
			order = order.toSpliced(from, 1).toSpliced(to, 0, moved);
		}
		to += 1;
	}
	return moves;
}

/**
 * Where the playing song is in the queue. The current place and the next one
 * win, as an album can have two songs with one name.
 */
export function placeInQueue(
	titles: readonly string[],
	playing: string,
	index: number,
): number {
	const find = (isSong: (title: string | undefined) => boolean) =>
		[index, index + 1].find((at) => isSong(titles[at])) ??
		titles.findIndex(isSong);
	const exact = find(
		(title) => title !== undefined && sameText(title, playing),
	);
	if (exact >= 0) return exact;
	const key = matchKey(playing);
	return find((title) => title !== undefined && matchKey(title) === key);
}
