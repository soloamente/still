import type { FeedPerson } from "@/components/feed/feed-person-avatar";
import {
	type CommunityListing,
	type CommunityTitleColumns,
	memberWrittenNote,
	toCommunityListing,
} from "@/lib/community-listing";
import {
	type HomeCommunityActivityItem,
	homeCommunityActivityRowKey,
} from "@/lib/home-community-activity";

export type ActivityLogPayload = FeedPerson &
	CommunityTitleColumns & {
		log: {
			id: string;
			userId: string;
			rating: number | null;
			liked: boolean;
			rewatch: boolean;
			note: string | null;
			containsSpoilers?: boolean;
			gameStatus?: string | null;
			logScope?: "show" | "season" | "episode" | null;
			seasonNumber?: number | null;
			episodeNumber?: number | null;
		};
	};

export type ActivityReviewPayload = FeedPerson &
	CommunityTitleColumns & {
		review: {
			id: string;
			userId: string;
			title: string | null;
			body: string;
			rating: number | null;
			likesCount: number;
			commentsCount: number;
			publishedAt: string;
			containsSpoilers?: boolean;
			audioUrl?: string | null;
			audioDurationMs?: number | null;
		};
	};

/** One title inside a person's day; several episodes of a show share one. */
export type ActivityLoggedTitle = {
	listing: CommunityListing;
	/** Newest log for the title. */
	log: ActivityLogPayload["log"];
	logCount: number;
};

export type ActivityEntry =
	| {
			type: "logs";
			key: string;
			at: string;
			person: FeedPerson;
			titles: ActivityLoggedTitle[];
	  }
	| { type: "item"; key: string; at: string; item: HomeCommunityActivityItem };

export type ActivityDay = {
	/** `YYYY-MM-DD` in the given time zone. */
	key: string;
	entries: ActivityEntry[];
};

function dayKey(at: string | Date, timeZone: string): string {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(new Date(at));
}

function addTitle(
	titles: ActivityLoggedTitle[],
	listing: CommunityListing,
	log: ActivityLogPayload["log"],
): ActivityLoggedTitle[] {
	const known = titles.some((title) => title.listing.key === listing.key);
	if (!known) return [...titles, { listing, log, logCount: 1 }];
	return titles.map((title) =>
		title.listing.key === listing.key
			? { ...title, logCount: title.logCount + 1 }
			: title,
	);
}

/** Titles someone reviewed that day: the review already says they watched it. */
function reviewedTitleKeys(
	items: readonly HomeCommunityActivityItem[],
	timeZone: string,
): Set<string> {
	const keys = items.flatMap((item) => {
		if (item.kind !== "review") return [];
		const payload = item.payload as ActivityReviewPayload;
		const listing = toCommunityListing(payload);
		if (!listing) return [];
		return [
			`${dayKey(item.at, timeZone)}|${payload.review.userId}|${listing.key}`,
		];
	});
	return new Set(keys);
}

/**
 * Turns the newest-first feed into days. Everything one person logged in a day
 * becomes a single entry, so an evening of films reads as one row of posters
 * instead of pushing everyone else off the page.
 */
export function groupActivityByDay(
	items: readonly HomeCommunityActivityItem[],
	timeZone: string,
): ActivityDay[] {
	const reviewed = reviewedTitleKeys(items, timeZone);
	const days = new Map<string, ActivityEntry[]>();

	for (const item of items) {
		const day = dayKey(item.at, timeZone);
		const entries = days.get(day) ?? [];

		if (item.kind !== "log") {
			const key = homeCommunityActivityRowKey(item);
			days.set(day, [...entries, { type: "item", key, at: item.at, item }]);
			continue;
		}

		const payload = item.payload as ActivityLogPayload;
		const listing = toCommunityListing(payload);
		if (!listing) continue;
		if (
			!memberWrittenNote(payload.log.note) &&
			reviewed.has(`${day}|${payload.log.userId}|${listing.key}`)
		) {
			continue;
		}

		const key = `logs:${day}:${payload.log.userId}`;
		const existing = entries.find((entry) => entry.key === key);
		if (existing?.type === "logs") {
			const titles = addTitle(existing.titles, listing, payload.log);
			days.set(
				day,
				entries.map((entry) =>
					entry === existing ? { ...existing, titles } : entry,
				),
			);
			continue;
		}
		days.set(day, [
			...entries,
			{
				type: "logs",
				key,
				at: item.at,
				person: { user: payload.user, profile: payload.profile },
				titles: [{ listing, log: payload.log, logCount: 1 }],
			},
		]);
	}

	return [...days].map(([key, entries]) => ({ key, entries }));
}

const DAY_MS = 86_400_000;

/** "Today", "Yesterday", "Monday" within the week, then the date. */
export function activityDayLabel(
	key: string,
	now: Date,
	timeZone: string,
): string {
	if (key === dayKey(now, timeZone)) return "Today";
	const day = new Date(`${key}T12:00:00Z`);
	const today = new Date(`${dayKey(now, timeZone)}T12:00:00Z`);
	const daysAgo = Math.round((today.getTime() - day.getTime()) / DAY_MS);
	if (daysAgo === 1) return "Yesterday";
	if (daysAgo > 1 && daysAgo < 7) {
		return day.toLocaleDateString("en-GB", {
			weekday: "long",
			timeZone: "UTC",
		});
	}
	return day.toLocaleDateString("en-GB", {
		day: "numeric",
		month: "long",
		...(day.getUTCFullYear() !== today.getUTCFullYear() && { year: "numeric" }),
		timeZone: "UTC",
	});
}

/** "watched 6 films", "played 1 game", or "logged 5 titles" for a mix. */
export function activityLogsSummary(
	titles: readonly ActivityLoggedTitle[],
): string {
	const kinds = new Set(titles.map((title) => title.listing.kind));
	const count = titles.length;
	if (kinds.size > 1) return `logged ${count} titles`;
	const plural = count === 1 ? "" : "s";
	if (kinds.has("game")) return `played ${count} game${plural}`;
	if (kinds.has("tv")) return `watched ${count} show${plural}`;
	return `watched ${count} film${plural}`;
}

/** What exactly was logged when it wasn't the whole title: "3 logs", "S2 E4". */
export function activityTitleDetail({
	listing,
	log,
	logCount,
}: ActivityLoggedTitle): string | null {
	if (logCount > 1) return `${logCount} logs`;
	if (listing.kind === "game") {
		return log.gameStatus
			? log.gameStatus.charAt(0).toUpperCase() + log.gameStatus.slice(1)
			: null;
	}
	if (listing.kind === "tv" && log.seasonNumber != null) {
		if (log.logScope === "episode" && log.episodeNumber != null) {
			return `S${log.seasonNumber} E${log.episodeNumber}`;
		}
		if (log.logScope === "season") return `Season ${log.seasonNumber}`;
	}
	return log.rewatch ? "Rewatch" : null;
}
