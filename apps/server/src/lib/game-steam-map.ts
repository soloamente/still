export type SteamAppDetailsPayload = {
	price_overview?: {
		currency?: string;
		initial?: number;
		final?: number;
		discount_percent?: number;
	} | null;
	pc_requirements?: { minimum?: string; recommended?: string } | null;
	dlc?: readonly { name?: string | null }[] | null;
	achievements?: {
		highlighted?: readonly {
			name?: string;
			description?: string;
			icon?: string;
		}[];
	} | null;
	movies?: readonly {
		webm?: { max?: string | null } | null;
	}[];
};

export type SteamReviewsPage = {
	reviews: readonly {
		recommendationid: string;
		review: string;
		author: { steamid: string };
	}[];
};

export type MappedSteamPrice = {
	currency: string;
	initialCents: number;
	finalCents: number;
	discountPercent: number;
};

export type MappedSteamAchievement = {
	name: string;
	description: string;
	icon: string;
};

export function mapSteamAppDetails(
	payload: SteamAppDetailsPayload,
	_region: string,
): {
	price: MappedSteamPrice | null;
	requirements: { minimum?: string; recommended?: string } | null;
	dlc: string[];
	achievements: MappedSteamAchievement[];
} {
	const overview = payload.price_overview;
	const price =
		overview?.currency != null &&
		overview.initial != null &&
		overview.final != null &&
		overview.discount_percent != null
			? {
					currency: overview.currency,
					initialCents: overview.initial,
					finalCents: overview.final,
					discountPercent: overview.discount_percent,
				}
			: null;

	const requirements = payload.pc_requirements
		? {
				...(payload.pc_requirements.minimum != null
					? { minimum: payload.pc_requirements.minimum }
					: {}),
				...(payload.pc_requirements.recommended != null
					? { recommended: payload.pc_requirements.recommended }
					: {}),
			}
		: null;

	const dlc =
		payload.dlc
			?.map((entry) => entry.name?.trim())
			.filter((name): name is string => Boolean(name)) ?? [];

	const achievements =
		payload.achievements?.highlighted
			?.map((entry) => ({
				name: entry.name ?? "",
				description: entry.description ?? "",
				icon: entry.icon ?? "",
			}))
			.filter((entry) => entry.name.length > 0) ?? [];

	return { price, requirements, dlc, achievements };
}

export function mapOwnSteamReview(
	page: SteamReviewsPage,
	steamId: string,
): { recommendationId: string; body: string } | null {
	for (const review of page.reviews) {
		if (review.author.steamid !== steamId) continue;
		return {
			recommendationId: review.recommendationid,
			body: review.review,
		};
	}
	return null;
}

/** Normalize a patron direct-review JSON object into the store review page shape. */
export function steamPatronRecommendedJsonToPage(
	payload: Record<string, unknown>,
): SteamReviewsPage | null {
	const recommendationRaw =
		payload.recommendationid ?? payload.recommendation_id ?? payload.id;
	const reviewRaw = payload.review ?? payload.review_text ?? payload.text;
	const author =
		payload.author && typeof payload.author === "object"
			? (payload.author as Record<string, unknown>)
			: null;
	const authorSteamId = author?.steamid ?? author?.steam_id ?? payload.steamid;
	if (
		recommendationRaw == null ||
		typeof reviewRaw !== "string" ||
		authorSteamId == null
	) {
		return null;
	}
	return {
		reviews: [
			{
				recommendationid: String(recommendationRaw),
				review: reviewRaw,
				author: { steamid: String(authorSteamId) },
			},
		],
	};
}

export function resolveGameTrailerUrl(
	steamPayload: Pick<SteamAppDetailsPayload, "movies">,
	igdbVideoId: string | null,
): string | null {
	const steamUrl = steamPayload.movies?.[0]?.webm?.max?.trim();
	if (steamUrl) return steamUrl;
	return igdbVideoId;
}
