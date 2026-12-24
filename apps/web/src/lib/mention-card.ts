import { PROFILE_PRIVATE_CODE } from "@/lib/content-private";
import { formatEngagementCountAbbrev } from "@/lib/format-engagement-count";
import { formatLogRatingDisplay } from "@/lib/log-rating";
import { profileBannerImageUrl } from "@/lib/profile-banner";
import { profileMediaCacheKey } from "@/lib/profile-media-cache-key";
import {
	shouldShowTasteArchetypePill,
	type TasteSignatureJson,
	tasteSignaturePillLabel,
} from "@/lib/sense-taste-signature";
import { tmdbPosterUrlFromPath } from "@/lib/tmdb-poster-url";

/** Where the viewer is in the season they are on. */
export type SeasonProgress = {
	seasonNumber: number;
	watched: number;
	total: number;
};

export type TitleMentionCard = {
	kind: "title";
	title: string;
	year: string | null;
	posterUrl: string | null;
	backdropUrl: string | null;
	/** Community score, ready to print. */
	score: string | null;
	progress: SeasonProgress | null;
};

/** Cast and crew: a face and the titles that stand for them. */
export type PersonMentionCard = {
	kind: "person";
	name: string;
	portraitUrl: string | null;
	posterUrls: string[];
};

export type MemberStat = { value: string; label: string };

/** A Sense member: who they are, what they track, and whether you follow them. */
export type MemberMentionCard = {
	kind: "member";
	name: string;
	handle: string;
	/** Null when the profile is private or gone, so there is nobody to follow. */
	userId: string | null;
	/** Raw `user.image`; the portrait component turns it into a loadable address. */
	avatarUrl: string | null;
	bannerUrl: string | null;
	planTier: string | null;
	staffRole: string | null;
	taste: string | null;
	bio: string | null;
	stats: MemberStat[];
	posterUrls: string[];
	isFollowing: boolean;
	isPrivate: boolean;
};

export type MentionCard =
	| TitleMentionCard
	| PersonMentionCard
	| MemberMentionCard;

type EpisodeRef = { seasonNumber: number; episodeNumber: number };

const FAN_POSTER_COUNT = 3;
const MEMBER_STAT_COUNT = 3;
const MEMBER_MEDIA_STAT_COUNT = 2;

function record(value: unknown): Record<string, unknown> {
	return typeof value === "object" && value !== null
		? (value as Record<string, unknown>)
		: {};
}

function list(value: unknown): Record<string, unknown>[] {
	return Array.isArray(value) ? value.map(record) : [];
}

function text(value: unknown): string | null {
	return typeof value === "string" && value.trim() ? value.trim() : null;
}

function isEpisodeRef(value: unknown): value is EpisodeRef {
	const row = record(value);
	return (
		typeof row.seasonNumber === "number" &&
		typeof row.episodeNumber === "number"
	);
}

/** `watch` is `GET /api/tv-watch/me/by-tv/:id`; `seasons` are TMDb's season rows. */
export function seasonProgress(
	watch: unknown,
	seasons: unknown,
): SeasonProgress | null {
	const { watchedEpisodes, nextEpisode } = record(watch);
	const watched = list(watchedEpisodes).filter(isEpisodeRef);
	if (watched.length === 0) return null;

	const seasonNumber = isEpisodeRef(nextEpisode)
		? nextEpisode.seasonNumber
		: Math.max(...watched.map((episode) => episode.seasonNumber));
	const season = list(seasons).find(
		(row) => row.season_number === seasonNumber,
	);
	const total =
		typeof season?.episode_count === "number" ? season.episode_count : 0;
	if (total <= 0) return null;

	const seen = new Set(
		watched
			.filter((episode) => episode.seasonNumber === seasonNumber)
			.map((episode) => episode.episodeNumber),
	);
	return { seasonNumber, watched: Math.min(seen.size, total), total };
}

/** `label` is the name as written in the review, used when the payload has none. */
export function titleMentionCard(
	label: string,
	payload: unknown,
	watch: unknown = null,
): TitleMentionCard {
	const row = record(payload);
	const average = record(row.community).averageRating;
	return {
		kind: "title",
		title: text(row.title) ?? label,
		year: typeof row.year === "number" ? String(row.year) : null,
		posterUrl: tmdbPosterUrlFromPath(text(row.posterPath), "w185"),
		backdropUrl: tmdbPosterUrlFromPath(text(row.backdropPath), "w780"),
		score: typeof average === "number" ? formatLogRatingDisplay(average) : null,
		progress: seasonProgress(watch, record(row.tmdbJson).seasons),
	};
}

export function personMentionCard(
	label: string,
	payload: unknown,
): PersonMentionCard {
	const row = record(payload);
	const person = record(row.person);
	const prominence = (credit: Record<string, unknown>) =>
		typeof credit.prominence === "number" ? credit.prominence : 0;
	return {
		kind: "person",
		name: text(person.name) ?? label,
		portraitUrl: text(person.profileUrl),
		posterUrls: list(row.filmography)
			.toSorted((a, b) => prominence(b) - prominence(a))
			.map((credit) => text(credit.posterUrl))
			.filter((url) => url !== null)
			.slice(0, FAN_POSTER_COUNT),
	};
}

function countOf(value: unknown): number {
	return typeof value === "number" && value > 0 ? value : 0;
}

function countStat(count: number, one: string, many: string): MemberStat {
	return {
		value: formatEngagementCountAbbrev(count),
		label: count === 1 ? one : many,
	};
}

/** Taste match first when known, then what they track most, then followers. */
function memberStats(
	row: Record<string, unknown>,
	overlapPayload: unknown,
): MemberStat[] {
	const titles = record(row.filmographyCounts);
	const media = [
		{ count: countOf(titles.movies), one: "film", many: "films" },
		{ count: countOf(titles.tv), one: "show", many: "shows" },
		{
			count: countOf(record(row.gameCounts).games),
			one: "game",
			many: "games",
		},
	]
		.filter(({ count }) => count > 0)
		.toSorted((a, b) => b.count - a.count)
		.slice(0, MEMBER_MEDIA_STAT_COUNT)
		.map(({ count, one, many }) => countStat(count, one, many));

	const overlap = record(record(overlapPayload).overlap);
	const match =
		typeof overlap.compatibilityPercent === "number" &&
		countOf(overlap.ratedOverlap) > 0
			? [
					{
						value: `${Math.round(overlap.compatibilityPercent)}%`,
						label: "match",
					},
				]
			: [];

	const followers = countOf(record(row.stats).followers);
	return [
		...match,
		...media,
		...(followers > 0 ? [countStat(followers, "follower", "followers")] : []),
	].slice(0, MEMBER_STAT_COUNT);
}

function tasteLabel(value: unknown): string | null {
	const signature = value as TasteSignatureJson | null;
	return shouldShowTasteArchetypePill(signature)
		? tasteSignaturePillLabel(signature)
		: null;
}

/** `overlap` is `GET /api/taste/overlap/:handle`, for viewers whose plan has it. */
export function memberMentionCard(
	label: string,
	handle: string,
	payload: unknown,
	overlap: unknown = null,
): MemberMentionCard {
	const row = record(payload);
	const profile = record(row.profile);
	const user = record(row.user);
	const bannerUrl = text(profile.bannerUrl);
	return {
		kind: "member",
		name: text(profile.displayName) ?? label,
		handle,
		userId: text(user.id),
		avatarUrl: text(user.image),
		bannerUrl: bannerUrl
			? profileBannerImageUrl(handle, profileMediaCacheKey(bannerUrl))
			: null,
		planTier: text(profile.planTier),
		staffRole: text(profile.staffRole),
		taste: tasteLabel(profile.tasteSignature),
		bio: text(profile.bio),
		stats: memberStats(row, overlap),
		posterUrls: list(record(row.showcaseResolved).items)
			.map((item) => tmdbPosterUrlFromPath(text(item.posterPath), "w185"))
			.filter((url) => url !== null)
			.slice(0, FAN_POSTER_COUNT),
		isFollowing: row.isFollowing === true,
		isPrivate: row.code === PROFILE_PRIVATE_CODE,
	};
}
