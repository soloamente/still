import type { ShowcaseItem } from "@still/db";

export type OnboardingTitleKind = "movie" | "tv" | "game";

/** One rated title sent by onboarding. `rating` is stored tenths, 1–100. */
export type OnboardingTasteItem = {
	kind: OnboardingTitleKind;
	id: number;
	rating: number;
	liked: boolean;
};

/** Most titles one save accepts. The deck holds about 120. */
export const ONBOARDING_TASTE_MAX_ITEMS = 150;
/** Spotlight slots per profile side: films and shows share one, games have theirs. */
const SPOTLIGHT_SLOTS = 4;
/** A title scored below 6 is not something to show off, unless it is a favorite. */
const SPOTLIGHT_MIN_RATING = 60;

export function onboardingTitleKey(item: {
	kind: OnboardingTitleKind;
	id: number;
}): string {
	return `${item.kind}:${item.id}`;
}

/** Last score wins when a title is sent twice; order of first appearance stays. */
export function dedupeOnboardingTaste(
	items: readonly OnboardingTasteItem[],
): OnboardingTasteItem[] {
	const byKey = new Map<string, OnboardingTasteItem>();
	for (const item of items) byKey.set(onboardingTitleKey(item), item);
	return [...byKey.values()];
}

/** Split into titles that need a new diary log and titles that already have one. */
export function planOnboardingTasteWrites(
	items: readonly OnboardingTasteItem[],
	existingLogIdByKey: ReadonlyMap<string, string>,
): {
	inserts: OnboardingTasteItem[];
	updates: { logId: string; item: OnboardingTasteItem }[];
} {
	const inserts: OnboardingTasteItem[] = [];
	const updates: { logId: string; item: OnboardingTasteItem }[] = [];
	for (const item of items) {
		const logId = existingLogIdByKey.get(onboardingTitleKey(item));
		if (logId) updates.push({ logId, item });
		else inserts.push(item);
	}
	return { inserts, updates };
}

function toShowcaseItem(item: OnboardingTasteItem): ShowcaseItem {
	return item.kind === "tv"
		? { kind: "tv", id: item.id, logScope: "show" }
		: { kind: item.kind, id: item.id };
}

/** First spotlight: favorites, then the highest scores. */
export function onboardingShowcaseItems(
	items: readonly OnboardingTasteItem[],
): ShowcaseItem[] {
	const ranked = items
		.filter((item) => item.liked || item.rating >= SPOTLIGHT_MIN_RATING)
		.sort((a, b) => Number(b.liked) - Number(a.liked) || b.rating - a.rating);
	return [
		...ranked.filter((item) => item.kind !== "game").slice(0, SPOTLIGHT_SLOTS),
		...ranked.filter((item) => item.kind === "game").slice(0, SPOTLIGHT_SLOTS),
	].map(toShowcaseItem);
}

/** Puts rows back in the curated order; ids without a row are left out. */
export function orderDeckTitles<T extends { id: number }>(
	ids: readonly number[],
	titles: readonly T[],
): T[] {
	const byId = new Map(titles.map((title) => [title.id, title]));
	return ids.flatMap((id) => byId.get(id) ?? []);
}
