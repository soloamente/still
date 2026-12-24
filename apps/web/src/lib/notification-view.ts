import type { StaffRole } from "@/lib/staff-role-labels";

/** Added to `payload.visual` by `GET /api/notifications`. */
export type NotificationActor = {
	handle: string;
	displayName: string;
	image: string | null;
	avatarIsAnimated: boolean;
	planTier: string | null;
	staffRole: StaffRole | null;
};

type NotificationVisual = {
	actor?: NotificationActor;
	listing?: { title: string; posterPath: string | null };
	quote?: string;
};

type NotificationInput = {
	kind: string;
	title: string;
	body: string | null;
	payload: Record<string, unknown>;
};

/**
 * `person`: someone did something, so their portrait leads and the row reads as
 * a sentence. `title`: news about a film, show or line, so the poster leads.
 */
export type NotificationView = {
	layout: "person" | "title";
	actor: NotificationActor | null;
	posterPath: string | null;
	/** Square cover, for music. */
	coverUrl: string | null;
	/** Small line above the headline. */
	eyebrow: string | null;
	/** Name that opens the sentence, in bold. */
	lead: string | null;
	headline: string;
	/** Film or show that closes the sentence, in bold. */
	subject: string | null;
	detail: string | null;
};

const PERSON_VERBS: Record<string, { alone: string; about: string }> = {
	"follow.created": {
		alone: "started following you",
		about: "started following you",
	},
	"review.liked": {
		alone: "liked your review",
		about: "liked your review of",
	},
	"comment.on_review": {
		alone: "commented on your review",
		about: "commented on your review of",
	},
	"comment.replied": {
		alone: "replied to your comment",
		about: "replied to your comment on",
	},
	"mention.in_review_or_comment": {
		alone: "mentioned you",
		about: "mentioned you in a review of",
	},
	"taste.challenge": {
		alone: "wants to compare tastes",
		about: "wants to compare tastes",
	},
	"devoted.request": {
		alone: "asked for Devoted access",
		about: "asked for Devoted access",
	},
};

const BADGE_PREFIX = "Badge unlocked: ";

function episodeLabel(payload: Record<string, unknown>): string | null {
	const { seasonNumber, episodeNumber } = payload;
	return typeof seasonNumber === "number" && typeof episodeNumber === "number"
		? `S${seasonNumber} E${episodeNumber}`
		: null;
}

/** Turns an inbox row into what it shows; anything unknown keeps the server's text. */
export function notificationView(row: NotificationInput): NotificationView {
	const visual = (row.payload.visual ?? {}) as NotificationVisual;
	const actor = visual.actor ?? null;
	const listing = visual.listing ?? null;
	const base: NotificationView = {
		layout: listing ? "title" : "person",
		actor,
		posterPath: listing?.posterPath ?? null,
		coverUrl: null,
		eyebrow: null,
		lead: null,
		headline: row.title,
		subject: null,
		detail: row.body,
	};

	const verb = PERSON_VERBS[row.kind];
	if (verb && actor) {
		return {
			...base,
			layout: "person",
			lead: actor.displayName,
			headline: listing ? verb.about : verb.alone,
			subject: listing?.title ?? null,
			detail: null,
		};
	}
	if (row.kind === "recommendation.received" && row.payload.sealed === true) {
		return actor
			? {
					...base,
					lead: actor.displayName,
					headline: "sent you a sealed recommendation",
				}
			: base;
	}
	if (row.kind === "recommendation.received" && listing) {
		const sender = actor?.displayName ?? row.payload.fromName;
		return {
			...base,
			eyebrow:
				typeof sender === "string" ? `${sender} recommends` : "Recommended",
			headline: listing.title,
		};
	}
	if (row.kind.startsWith("quote.submission.") && visual.quote) {
		const isApproved = row.kind === "quote.submission.approved";
		const { staffNote } = row.payload;
		const from = [listing?.title, episodeLabel(row.payload)]
			.filter(Boolean)
			.join(" · ");
		return {
			...base,
			layout: "title",
			eyebrow: isApproved ? "Quote approved" : "Quote not approved",
			headline: `“${visual.quote}”`,
			detail: !isApproved && typeof staffNote === "string" ? staffNote : from,
		};
	}
	const { albumTitle, coverUrl } = row.payload;
	if (row.kind === "music_artist_release" && typeof albumTitle === "string") {
		return {
			...base,
			layout: "title",
			coverUrl: typeof coverUrl === "string" ? coverUrl : null,
			eyebrow: row.title,
			headline: albumTitle,
			detail: null,
		};
	}
	if (row.kind === "watchlist_now_streaming" && listing) {
		return {
			...base,
			eyebrow: "Now streaming",
			headline: listing.title,
		};
	}
	if (row.title.startsWith(BADGE_PREFIX)) {
		return {
			...base,
			eyebrow: "Badge unlocked",
			headline: row.title.slice(BADGE_PREFIX.length),
		};
	}
	return base;
}
