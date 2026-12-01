import { isSteamMediaUrl } from "./game-steam-media";

export type SteamAppDetailsPayload = {
	price_overview?: {
		currency?: string;
		initial?: number;
		final?: number;
		discount_percent?: number;
	} | null;
	pc_requirements?: SteamRequirementsField;
	/** Steam sends `[]` (not null) when a platform has no requirements. */
	mac_requirements?: SteamRequirementsField;
	linux_requirements?: SteamRequirementsField;
	platforms?: { windows?: boolean; mac?: boolean; linux?: boolean } | null;
	dlc?: readonly { name?: string | null }[] | null;
	achievements?: {
		highlighted?: readonly {
			name?: string;
			description?: string;
			icon?: string;
		}[];
	} | null;
	movies?: readonly {
		id?: number;
		name?: string | null;
		thumbnail?: string | null;
		/** Steam dropped webm/mp4 trailers; HLS + DASH only. */
		hls_h264?: string | null;
		highlight?: boolean;
	}[];
	screenshots?: readonly { path_thumbnail?: string; path_full?: string }[];
	detailed_description?: string | null;
};

type SteamRequirementsField =
	| { minimum?: string; recommended?: string }
	| readonly unknown[]
	| null;

export type SteamRequirements = { minimum?: string; recommended?: string };

/** PC operating systems Steam lists requirements for. */
export type SteamRequirementsByPlatform = Partial<
	Record<"windows" | "mac" | "linux", SteamRequirements>
>;

function mapRequirementsField(
	field: SteamRequirementsField | undefined,
): SteamRequirements | null {
	if (!field || Array.isArray(field)) return null;
	const record = field as SteamRequirements;
	const out: SteamRequirements = {
		...(record.minimum?.trim() ? { minimum: record.minimum } : {}),
		...(record.recommended?.trim() ? { recommended: record.recommended } : {}),
	};
	return out.minimum || out.recommended ? out : null;
}

/** Requirements per OS, only for the OSes Steam says the game runs on. */
export function mapSteamRequirementsByPlatform(
	payload: SteamAppDetailsPayload,
): SteamRequirementsByPlatform {
	const supports = payload.platforms ?? { windows: true };
	const out: SteamRequirementsByPlatform = {};
	const windows = mapRequirementsField(payload.pc_requirements);
	if (windows && supports.windows !== false) out.windows = windows;
	const mac = mapRequirementsField(payload.mac_requirements);
	if (mac && supports.mac) out.mac = mac;
	const linux = mapRequirementsField(payload.linux_requirements);
	if (linux && supports.linux) out.linux = linux;
	return out;
}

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
	requirementsByPlatform: SteamRequirementsByPlatform;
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

	const requirementsByPlatform = mapSteamRequirementsByPlatform(payload);
	const requirements = mapRequirementsField(payload.pc_requirements);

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

	return { price, requirements, requirementsByPlatform, dlc, achievements };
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
	const usable = (steamPayload.movies ?? []).filter((movie) =>
		isSteamMediaUrl(movie.hls_h264),
	);
	const pick = usable.find((movie) => movie.highlight) ?? usable[0];
	return pick?.hls_h264 ?? igdbVideoId;
}
