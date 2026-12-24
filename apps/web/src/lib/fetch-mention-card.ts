import type { ContentMentionPart } from "@/lib/content-mentions";
import { PROFILE_PRIVATE_CODE } from "@/lib/content-private";
import {
	type MentionCard,
	memberMentionCard,
	personMentionCard,
	titleMentionCard,
} from "@/lib/mention-card";
import { mentionHoverPreviewCacheKey } from "@/lib/mention-hover-preview-cache-key";
import { isStillApiErrorPayload } from "@/lib/still-api-error-payload";
import { stillApiOrigin } from "@/lib/still-api-origin";

export type MentionEntityPart = Exclude<ContentMentionPart, { type: "text" }>;

/** Scores and watch progress move, so a card is only reused for a short while. */
const CARD_FRESH_MS = 60_000;
/** Comparing two diaries can be slow, and the card is worth showing without it. */
const TASTE_MATCH_WAIT_MS = 800;

export type MentionViewer = {
	isSignedIn: boolean;
	/** Taste comparison is part of some plans. */
	canCompareTastes: boolean;
};

type CachedCard = { card: Promise<MentionCard>; expiresAt: number };

const cache = new Map<string, CachedCard>();

/**
 * Null when the resource is missing. A private profile keeps its reply, so the card
 * can say so. Throws when the request itself fails.
 */
async function getJson(path: string): Promise<unknown> {
	const response = await fetch(`${stillApiOrigin()}${path}`, {
		credentials: "include",
	});
	if (response.status >= 500) {
		throw new Error(`Mention card request failed: ${response.status}`);
	}
	if (!response.ok && response.status !== 403) return null;
	const data: unknown = await response.json().catch(() => null);
	if (!isStillApiErrorPayload(data)) return response.ok ? data : null;
	return data.code === PROFILE_PRIVATE_CODE ? data : null;
}

/** Progress is extra: a title card is still worth showing without it. */
async function getWatchProgress(tvId: string | undefined): Promise<unknown> {
	try {
		return await getJson(`/api/tv-watch/me/by-tv/${tvId}`);
	} catch (error) {
		console.warn("[mention-card] watch progress unavailable", error);
		return null;
	}
}

async function getTasteMatch(handle: string): Promise<unknown> {
	const tooSlow = new Promise<null>((resolve) => {
		setTimeout(() => resolve(null), TASTE_MATCH_WAIT_MS);
	});
	try {
		return await Promise.race([
			getJson(`/api/taste/overlap/${handle}`),
			tooSlow,
		]);
	} catch (error) {
		console.warn("[mention-card] taste match unavailable", error);
		return null;
	}
}

async function loadCard(
	part: MentionEntityPart,
	{ isSignedIn, canCompareTastes }: MentionViewer,
): Promise<MentionCard> {
	switch (part.type) {
		case "listing": {
			const isShow = part.listingKind === "tv";
			const [payload, watch] = await Promise.all([
				getJson(`/api${part.href}`),
				isShow && isSignedIn
					? getWatchProgress(part.href.split("/").pop())
					: null,
			]);
			return titleMentionCard(part.label, payload, watch);
		}
		case "person":
			return personMentionCard(
				part.label,
				await getJson(`/api/people/${part.tmdbPersonId}`),
			);
		case "patron": {
			const handle = encodeURIComponent(part.handle);
			const [payload, overlap] = await Promise.all([
				getJson(`/api/profiles/${handle}`),
				isSignedIn && canCompareTastes ? getTasteMatch(handle) : null,
			]);
			return memberMentionCard(part.label, part.handle, payload, overlap);
		}
	}
}

function cacheKey(part: MentionEntityPart, viewer: MentionViewer): string {
	return `${mentionHoverPreviewCacheKey(part)}:${viewer.isSignedIn}:${viewer.canCompareTastes}`;
}

/** Keeps every other mention of the same thing in step after a change on one card. */
export function rememberMentionCard(
	part: MentionEntityPart,
	viewer: MentionViewer,
	card: MentionCard,
): void {
	cache.set(cacheKey(part, viewer), {
		card: Promise.resolve(card),
		expiresAt: Date.now() + CARD_FRESH_MS,
	});
}

/** Card for a mention, shared between every place that names the same thing. */
export function fetchMentionCard(
	part: MentionEntityPart,
	viewer: MentionViewer,
): Promise<MentionCard> {
	const key = cacheKey(part, viewer);
	const cached = cache.get(key);
	if (cached && cached.expiresAt > Date.now()) return cached.card;

	const card = loadCard(part, viewer);
	cache.set(key, { card, expiresAt: Date.now() + CARD_FRESH_MS });
	// A failed request must not stick, so the next hover tries again.
	card.catch(() => cache.delete(key));
	return card;
}
