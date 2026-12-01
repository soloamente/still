import { isEsrbAdultsOnly } from "./game-catalogue";
import { steamMinutesToHours } from "./game-library";
import { type GamePlatformGroup, groupForPlatform } from "./game-platform";

export type IgdbGamePayload = {
	id: number;
	name: string;
	first_release_date?: number | null;
	summary?: string | null;
	cover?: { image_id?: string | null } | null;
	popularity?: number | null;
	total_rating_count?: number | null;
	platforms?: readonly {
		id?: number;
		name?: string | null;
		platform_logo?: { image_id?: string | null } | null;
		platform_family?: { name: string | null } | null;
		platform?: {
			id: number;
			platform_family?: { name: string | null } | null;
		};
	}[];
	genres?: readonly { name?: string | null }[] | null;
	involved_companies?: readonly {
		company?: {
			id?: number | null;
			name?: string | null;
			logo?: { image_id?: string | null } | null;
		} | null;
		developer?: boolean;
		publisher?: boolean;
	}[];
	age_ratings?: readonly {
		organization?: { name?: string | null } | null;
		rating_category?: { rating?: string | null } | null;
	}[];
	time_to_beat?: {
		hastily?: number | null;
		normally?: number | null;
		completely?: number | null;
	} | null;
	version_parent?: number | null;
};

export type MappedGameColumns = {
	igdbId: number;
	title: string;
	year: number | null;
	summary: string | null;
	coverUrl: string | null;
	releaseDate: string | null;
	popularity: number;
	platforms: GamePlatformGroup[];
	developer: string | null;
	publisher: string | null;
	adultsOnly: boolean;
	browseable: boolean;
};

export type GameStudioMark = {
	/** IGDB company id — opens the studio's games sheet. */
	id?: number;
	name: string;
	logoUrl: string | null;
};

export type MappedGameDetailPayload = {
	timeToBeat?: {
		mainStory?: number;
		mainAndExtras?: number;
		completionist?: number;
	};
	/** Present after a genres fetch, including an empty list when IGDB has none. */
	genres?: string[];
	/** Publisher first, then a different developer. Logo may be missing. */
	studios?: GameStudioMark[];
};

function igdbSecondsToHours(seconds: number): number {
	return steamMinutesToHours(seconds / 60);
}

function mapAgeRatings(
	ratings: IgdbGamePayload["age_ratings"],
): { board: string; label: string }[] {
	if (!ratings?.length) return [];
	return ratings
		.map((rating) => {
			const board = rating.organization?.name?.trim();
			const label = rating.rating_category?.rating?.trim();
			if (!board || !label) return null;
			return { board, label };
		})
		.filter(
			(rating): rating is { board: string; label: string } => rating !== null,
		);
}

/** IGDB `game_time_to_beats` seconds → hours; undefined when IGDB has none. */
export function mapTimeToBeat(
	timeToBeat: NonNullable<IgdbGamePayload["time_to_beat"]>,
): MappedGameDetailPayload["timeToBeat"] {
	const mapped: NonNullable<MappedGameDetailPayload["timeToBeat"]> = {};

	if (timeToBeat.hastily != null) {
		mapped.mainStory = igdbSecondsToHours(timeToBeat.hastily);
	}
	if (timeToBeat.normally != null) {
		mapped.mainAndExtras = igdbSecondsToHours(timeToBeat.normally);
	}
	if (timeToBeat.completely != null) {
		mapped.completionist = igdbSecondsToHours(timeToBeat.completely);
	}

	return Object.keys(mapped).length > 0 ? mapped : undefined;
}

function igdbCompanyLogoUrl(imageId: string | null | undefined): string | null {
	const id = imageId?.trim();
	if (!id) return null;
	return `https://images.igdb.com/igdb/image/upload/t_logo_med/${id}.png`;
}

function mapGenres(genres: IgdbGamePayload["genres"]): string[] {
	if (!genres?.length) return [];
	const names: string[] = [];
	const seen = new Set<string>();
	for (const genre of genres) {
		const name = genre.name?.trim();
		if (!name) continue;
		const key = name.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		names.push(name);
	}
	return names;
}

/** Publisher mark first, then the developer when it is a different company. */
function mapStudioMarks(
	companies: IgdbGamePayload["involved_companies"],
): GameStudioMark[] {
	if (!companies?.length) return [];
	const marks: GameStudioMark[] = [];
	const seen = new Set<string>();
	const ranked = [
		...companies.filter((entry) => entry.publisher),
		...companies.filter((entry) => entry.developer),
	];
	for (const entry of ranked) {
		const name = entry.company?.name?.trim();
		if (!name) continue;
		const key = name.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		const companyId = entry.company?.id;
		marks.push({
			...(typeof companyId === "number" ? { id: companyId } : {}),
			name,
			logoUrl: igdbCompanyLogoUrl(entry.company?.logo?.image_id),
		});
		if (marks.length >= 2) break;
	}
	return marks;
}

function uniquePlatformGroups(
	platforms: IgdbGamePayload["platforms"],
): GamePlatformGroup[] {
	if (!platforms?.length) return [];
	const seen = new Set<GamePlatformGroup>();
	const groups: GamePlatformGroup[] = [];
	for (const entry of platforms) {
		const id = entry.platform?.id ?? entry.id;
		if (id == null) continue;
		const group = groupForPlatform({
			id,
			family:
				entry.platform?.platform_family?.name ??
				entry.platform_family?.name ??
				null,
		});
		if (seen.has(group)) continue;
		seen.add(group);
		groups.push(group);
	}
	return groups;
}

function releaseDateFromUnix(seconds: number | null | undefined): {
	releaseDate: string | null;
	year: number | null;
} {
	if (seconds == null) return { releaseDate: null, year: null };
	const date = new Date(seconds * 1000);
	if (Number.isNaN(date.getTime())) return { releaseDate: null, year: null };
	return { releaseDate: date.toISOString(), year: date.getUTCFullYear() };
}

export function mapIgdbGame(payload: IgdbGamePayload): {
	columns: MappedGameColumns;
	detailPayload: MappedGameDetailPayload;
} {
	const ageRatings = mapAgeRatings(payload.age_ratings);
	const { releaseDate, year } = releaseDateFromUnix(payload.first_release_date);
	const imageId = payload.cover?.image_id?.trim();

	const detailPayload: MappedGameDetailPayload = {};
	if (payload.time_to_beat) {
		const timeToBeat = mapTimeToBeat(payload.time_to_beat);
		if (timeToBeat) detailPayload.timeToBeat = timeToBeat;
	}
	detailPayload.genres = mapGenres(payload.genres);
	detailPayload.studios = mapStudioMarks(payload.involved_companies);

	let developer: string | null = null;
	let publisher: string | null = null;
	for (const entry of payload.involved_companies ?? []) {
		const companyName = entry.company?.name?.trim();
		if (!companyName) continue;
		if (entry.developer && !developer) developer = companyName;
		if (entry.publisher && !publisher) publisher = companyName;
	}

	const columns: MappedGameColumns = {
		igdbId: payload.id,
		title: payload.name,
		year,
		summary: payload.summary?.trim() || null,
		coverUrl: imageId
			? `https://images.igdb.com/igdb/image/upload/t_cover_big_2x/${imageId}.jpg`
			: null,
		releaseDate,
		// Fallback when a payload has no PopScore visit value. The popular rail overwrites this.
		popularity: payload.popularity ?? payload.total_rating_count ?? 0,
		platforms: uniquePlatformGroups(payload.platforms),
		developer,
		publisher,
		adultsOnly: isEsrbAdultsOnly(ageRatings),
		browseable: payload.version_parent == null,
	};

	return { columns, detailPayload };
}
