import type { TasteMatchMovie } from "@/lib/taste-matched-discovery";

/**
 * Session-scoped link between the Today pick and its title page:
 * - detail shows a small **Today’s pick** cue + the same reason line as Home;
 * - logging / watchlisting on detail marks the pick complete, so Home (which
 *   unmounted on navigation) restores it as done instead of rotating it away.
 * Not a DB flag — cleared on **Pick another** / **Not interested** or after the TTL.
 */

export const TODAY_PICK_CONTINUITY_KEY = "still:today-pick:v1";

/** Long enough for a detail visit + back; short enough that tomorrow's pick starts clean. */
export const TODAY_PICK_CONTINUITY_TTL_MS = 2 * 60 * 60 * 1000;

export type TodayPickCompletedVia = "diary" | "watchlist";

/** One skipped title. The same TMDb number can be both a film and a show. */
type TodayPickSkippedTitle = {
	tmdbId: number;
	mediaKind: "movie" | "tv";
};

/**
 * Which stored Today pin to read or write.
 * `both` is its own session key so a combined pick cannot replace Films or Shows.
 * The stored pin still records `movie` or `tv` — that is the title, not the slot.
 */
export type TodayPickSlot = "movie" | "tv" | "both";

export type TodayPickContinuity = {
	tmdbId: number;
	mediaKind: "movie" | "tv";
	/** Home's one-line reason (e.g. "Because you gravitate toward thrillers"). */
	reason: string;
	/** Snapshot so Home can re-show the finished pick after the server drops it. */
	film: TasteMatchMovie;
	setAt: number;
	completedVia: TodayPickCompletedVia | null;
	/** Diary log waiting on the in-place rating step; missing or non-string JSON is `null`. */
	pendingLogId: string | null;
	/** Calendar day (YYYY-MM-DD) this pin belongs to; empty for legacy TTL-only entries. */
	dayKey: string;
	/** Titles skipped via pick-another / not-interested for this day. */
	skippedIds: number[];
	/**
	 * Skip list with catalogue kind. `skippedIds` stays the id list callers
	 * already pass; this keeps a film and a show that share one number apart.
	 */
	skippedTitles: TodayPickSkippedTitle[];
};

export type TodayPickContinuityStorage = Pick<
	Storage,
	"getItem" | "setItem" | "removeItem"
>;

type StorageOpts = {
	/** `null` = no storage (SSR, blocked); omitted = `window.sessionStorage`. */
	storage?: TodayPickContinuityStorage | null;
	now?: number;
	/** Which Today pin to read/write. `movie` keeps the legacy key; `both` is its own key. */
	media?: TodayPickSlot;
	/** When set, continuity is pinned to this calendar day instead of the two-hour TTL. */
	dayKey?: string;
};

/** Session storage key per catalogue. Movies, TV, and Both do not share a slot. */
export function todayPickContinuityKey(media: TodayPickSlot = "movie"): string {
	switch (media) {
		case "tv":
			return "still:today-pick:v1:tv";
		case "both":
			return "still:today-pick:v1:both";
		case "movie":
			return TODAY_PICK_CONTINUITY_KEY;
		default: {
			const unreachable: never = media;
			return unreachable;
		}
	}
}

/**
 * Movie and TV slots are that catalogue. Both still names the title's own kind
 * so a film skip does not also skip a show that reused the TMDb id.
 * Movie payloads omit `mediaKind`, so an unset kind stays a film.
 */
function pinMediaKind(
	slot: TodayPickSlot,
	film: TasteMatchMovie,
): "movie" | "tv" {
	switch (slot) {
		case "movie":
			return "movie";
		case "tv":
			return "tv";
		case "both":
			return film.mediaKind === "tv" ? "tv" : "movie";
		default: {
			const unreachable: never = slot;
			return unreachable;
		}
	}
}

function resolveStorage(opts?: StorageOpts): TodayPickContinuityStorage | null {
	if (opts && "storage" in opts) return opts.storage ?? null;
	if (typeof window === "undefined") return null;
	try {
		return window.sessionStorage;
	} catch {
		// Safari private mode / blocked storage.
		return null;
	}
}

function safeRemove(storage: TodayPickContinuityStorage, key: string) {
	try {
		storage.removeItem(key);
	} catch {
		// Storage can throw when disabled — continuity is best-effort.
	}
}

function parseSkippedTitles(
	value: unknown,
	skippedIds: number[],
	mediaKind: "movie" | "tv",
): TodayPickSkippedTitle[] {
	// A stored list wins, including an empty one. Older pins only had ids.
	if (Array.isArray(value)) {
		const titles: TodayPickSkippedTitle[] = [];
		for (const item of value) {
			if (item == null || typeof item !== "object") continue;
			const title = item as Partial<TodayPickSkippedTitle>;
			if (
				typeof title.tmdbId !== "number" ||
				!Number.isFinite(title.tmdbId) ||
				title.tmdbId <= 0 ||
				(title.mediaKind !== "movie" && title.mediaKind !== "tv")
			) {
				continue;
			}
			titles.push({ tmdbId: title.tmdbId, mediaKind: title.mediaKind });
		}
		return titles;
	}
	return skippedIds.map((tmdbId) => ({ tmdbId, mediaKind }));
}

/**
 * Keep every stored skip whose id is still in the new list, both kinds included.
 * An id with no stored title takes the previous pin's kind, or the kind being
 * written when this is the first pin.
 */
function skippedTitlesForWrittenIds(
	skippedIds: number[],
	previous: TodayPickContinuity | null,
	writtenKind: "movie" | "tv",
): TodayPickSkippedTitle[] {
	const kept = (previous?.skippedTitles ?? []).filter((title) =>
		skippedIds.includes(title.tmdbId),
	);
	const covered = new Set(kept.map((title) => title.tmdbId));
	const fallbackKind = previous?.mediaKind ?? writtenKind;
	const added: TodayPickSkippedTitle[] = [];
	for (const tmdbId of skippedIds) {
		if (covered.has(tmdbId)) continue;
		covered.add(tmdbId);
		added.push({ tmdbId, mediaKind: fallbackKind });
	}
	return [...kept, ...added];
}

function isFilmSnapshot(value: unknown): value is TasteMatchMovie {
	if (value == null || typeof value !== "object") return false;
	const film = value as Partial<TasteMatchMovie>;
	return typeof film.tmdbId === "number" && typeof film.title === "string";
}

function parseEntry(
	raw: string | null,
	slot: TodayPickSlot,
): TodayPickContinuity | null {
	if (!raw) return null;
	let data: unknown;
	try {
		data = JSON.parse(raw);
	} catch {
		return null;
	}
	if (data == null || typeof data !== "object") return null;
	const entry = data as Partial<TodayPickContinuity>;
	const mediaKind =
		entry.mediaKind === "movie" || entry.mediaKind === "tv"
			? entry.mediaKind
			: null;
	// Films and Shows reject the other catalogue. Both accepts either title.
	const slotMismatch = slot !== "both" && mediaKind !== slot;
	if (
		typeof entry.tmdbId !== "number" ||
		mediaKind == null ||
		slotMismatch ||
		typeof entry.reason !== "string" ||
		typeof entry.setAt !== "number" ||
		!isFilmSnapshot(entry.film) ||
		entry.film.tmdbId !== entry.tmdbId
	) {
		return null;
	}
	const completedVia =
		entry.completedVia === "diary" || entry.completedVia === "watchlist"
			? entry.completedVia
			: null;
	const pendingLogId =
		typeof entry.pendingLogId === "string" ? entry.pendingLogId : null;
	// Legacy JSON without dayKey still parses for the TTL-only read path.
	const dayKey =
		typeof entry.dayKey === "string" && entry.dayKey.length > 0
			? entry.dayKey
			: "";
	const skippedIds = Array.isArray(entry.skippedIds)
		? entry.skippedIds.filter(
				(id): id is number =>
					typeof id === "number" && Number.isFinite(id) && id > 0,
			)
		: [];
	return {
		tmdbId: entry.tmdbId,
		mediaKind,
		reason: entry.reason,
		film: entry.film,
		setAt: entry.setAt,
		completedVia,
		pendingLogId,
		dayKey,
		skippedIds,
		skippedTitles: parseSkippedTitles(
			entry.skippedTitles,
			skippedIds,
			mediaKind,
		),
	};
}

function writeEntry(
	storage: TodayPickContinuityStorage,
	key: string,
	entry: TodayPickContinuity,
) {
	try {
		storage.setItem(key, JSON.stringify(entry));
	} catch {
		// Quota / disabled storage — the cue simply won't show.
	}
}

/** Called when the patron opens the Today pick's title page. */
export function writeTodayPickContinuity(
	input: {
		film: TasteMatchMovie;
		reason: string;
		media?: TodayPickSlot;
		dayKey?: string;
		skippedIds?: number[];
		/** Pass `null` to clear; omit to keep the previous value when the same title matches. */
		pendingLogId?: string | null;
		/** Pass `null` to clear; omit to keep the previous value when the same title matches. */
		completedVia?: TodayPickCompletedVia | null;
	},
	opts?: StorageOpts,
): void {
	const storage = resolveStorage(opts);
	if (!storage) return;
	const media = input.media ?? "movie";
	const key = todayPickContinuityKey(media);
	const previous = parseEntry(readRaw(storage, key), media);
	const mediaKind = pinMediaKind(media, input.film);
	// Same number on the other catalogue is a different title.
	const sameFilm =
		previous != null &&
		previous.tmdbId === input.film.tmdbId &&
		previous.mediaKind === mediaKind;
	const skippedIds = input.skippedIds ?? [];
	writeEntry(storage, key, {
		tmdbId: input.film.tmdbId,
		mediaKind,
		reason: input.reason,
		film: input.film,
		setAt: opts?.now ?? Date.now(),
		// Re-opening the same finished pick keeps its completion unless overridden.
		completedVia:
			"completedVia" in input
				? (input.completedVia ?? null)
				: sameFilm
					? (previous?.completedVia ?? null)
					: null,
		pendingLogId:
			"pendingLogId" in input
				? (input.pendingLogId ?? null)
				: sameFilm
					? (previous?.pendingLogId ?? null)
					: null,
		dayKey: input.dayKey ?? "",
		skippedIds,
		skippedTitles: skippedTitlesForWrittenIds(skippedIds, previous, mediaKind),
	});
}

function readRaw(
	storage: TodayPickContinuityStorage,
	key: string,
): string | null {
	try {
		return storage.getItem(key);
	} catch {
		return null;
	}
}

/** Current entry, or `null` when missing / malformed / expired (those are removed). */
export function readTodayPickContinuity(
	opts?: StorageOpts,
): TodayPickContinuity | null {
	const storage = resolveStorage(opts);
	if (!storage) return null;
	const media = opts?.media ?? "movie";
	const key = todayPickContinuityKey(media);
	const raw = readRaw(storage, key);
	const entry = parseEntry(raw, media);
	if (opts?.dayKey) {
		if (!entry || entry.dayKey !== opts.dayKey) {
			if (raw != null) safeRemove(storage, key);
			return null;
		}
		return entry;
	}
	const now = opts?.now ?? Date.now();
	if (!entry || now - entry.setAt > TODAY_PICK_CONTINUITY_TTL_MS) {
		if (raw != null) safeRemove(storage, key);
		return null;
	}
	return entry;
}

/** Record a skipped title for the current day's pin (pick-another / not-interested). */
export function skipTodayPickContinuity(
	tmdbId: number,
	opts?: StorageOpts,
): void {
	const storage = resolveStorage(opts);
	if (!storage) return;
	const media = opts?.media ?? "movie";
	const entry = readTodayPickContinuity({
		storage,
		now: opts?.now,
		media,
		dayKey: opts?.dayKey,
	});
	if (!entry) return;
	// The number may already be skipped as the other catalogue. Record this kind too.
	const kindAlreadySkipped = entry.skippedTitles.some(
		(title) => title.tmdbId === tmdbId && title.mediaKind === entry.mediaKind,
	);
	if (kindAlreadySkipped) return;
	const skippedIds = entry.skippedIds.includes(tmdbId)
		? entry.skippedIds
		: [...entry.skippedIds, tmdbId];
	writeEntry(storage, todayPickContinuityKey(media), {
		...entry,
		skippedIds,
		skippedTitles: [
			...entry.skippedTitles,
			{ tmdbId, mediaKind: entry.mediaKind },
		],
	});
}

/**
 * Skip this title on every pin that is actually showing it.
 * A film pin and a Both pin holding that film both record the id.
 * A series pin with the same TMDb number does not, because its kind differs.
 */
export function skipTodayPickOnMatchingPins(
	tmdbId: number,
	mediaKind: "movie" | "tv",
	opts?: Omit<StorageOpts, "media">,
): void {
	const slots: readonly TodayPickSlot[] = ["movie", "tv", "both"];
	for (const media of slots) {
		const entry = readTodayPickContinuity({ ...opts, media });
		if (!entry || entry.tmdbId !== tmdbId || entry.mediaKind !== mediaKind) {
			continue;
		}
		skipTodayPickContinuity(tmdbId, { ...opts, media });
	}
}

export function clearTodayPickContinuity(opts?: StorageOpts): void {
	const storage = resolveStorage(opts);
	if (!storage) return;
	const key = todayPickContinuityKey(opts?.media ?? "movie");
	safeRemove(storage, key);
}

/**
 * Mark the continuity pick finished from any surface (detail Quick Log,
 * watchlist). Other titles are ignored; a diary log is never downgraded.
 */
export function markTodayPickContinuityCompleted(
	tmdbId: number,
	via: TodayPickCompletedVia,
	opts?: StorageOpts,
): void {
	const storage = resolveStorage(opts);
	if (!storage) return;
	const media = opts?.media ?? "movie";
	const key = todayPickContinuityKey(media);
	const entry = readTodayPickContinuity({ storage, now: opts?.now, media });
	if (!entry || entry.tmdbId !== tmdbId) return;
	if (entry.completedVia === "diary") return;
	writeEntry(storage, key, { ...entry, completedVia: via });
}

/** Detail cue for this title, or `null` when it wasn't opened from the Today pick. */
export function todayPickDetailCue(
	entry: TodayPickContinuity | null,
	mediaKind: "movie" | "tv",
	tmdbId: number,
): { reason: string } | null {
	if (!entry || entry.mediaKind !== mediaKind || entry.tmdbId !== tmdbId) {
		return null;
	}
	return { reason: entry.reason };
}
