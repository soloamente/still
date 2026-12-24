import type {
	TvWatchEpisodeRow,
	TvWatchNextEpisode,
} from "@/lib/tv-watch-types";

const MS_PER_DAY = 86_400_000;
/** Episode aired in the last N days → show “New episode” on continue-watching tiles. */
const NEW_EPISODE_RECENT_DAYS = 7;

function parseYyyyMmDd(airDate: string | null | undefined): string | null {
	if (!airDate || typeof airDate !== "string") return null;
	const m = /^\d{4}-\d{2}-\d{2}$/.exec(airDate.trim());
	return m ? airDate.trim() : null;
}

function hasLoggedNextEpisode(
	watched: readonly TvWatchEpisodeRow[] | undefined,
	next: TvWatchNextEpisode | null,
): boolean {
	if (!next || !watched?.length) return false;
	return watched.some(
		(e) =>
			e.seasonNumber === next.seasonNumber &&
			e.episodeNumber === next.episodeNumber,
	);
}

/**
 * Next episode on the rail is “new” when it has a parseable air date in the last week
 * in the viewer's local calendar and that episode is not yet in the patron's log.
 */
export function getContinueWatchingNewEpisodeTag(input: {
	nextEpisode: TvWatchNextEpisode | null;
	watchedEpisodes: TvWatchEpisodeRow[] | undefined;
	nowMs?: number;
}): "New episode" | null {
	const { nextEpisode, watchedEpisodes, nowMs = Date.now() } = input;
	if (!nextEpisode || hasLoggedNextEpisode(watchedEpisodes, nextEpisode)) {
		return null;
	}
	const key = parseYyyyMmDd(nextEpisode.airDate);
	if (!key) return null;
	const [y, mo, d] = key.split("-").map((n) => Number(n));
	if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d))
		return null;
	const air = new Date(y, mo - 1, d);
	if (Number.isNaN(air.getTime())) return null;
	const ageDays = (nowMs - air.getTime()) / MS_PER_DAY;
	if (ageDays < 0 || ageDays > NEW_EPISODE_RECENT_DAYS) return null;
	return "New episode";
}
