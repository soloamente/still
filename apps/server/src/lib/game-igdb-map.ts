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
	platforms?: readonly {
		platform: {
			id: number;
			platform_family?: { name: string | null } | null;
		};
	}[];
	involved_companies?: readonly {
		company: { name: string };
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

export type MappedGameDetailPayload = {
	timeToBeat?: {
		mainStory?: number;
		mainAndExtras?: number;
		completionist?: number;
	};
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

function mapTimeToBeat(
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

function uniquePlatformGroups(
	platforms: IgdbGamePayload["platforms"],
): GamePlatformGroup[] {
	if (!platforms?.length) return [];
	const seen = new Set<GamePlatformGroup>();
	const groups: GamePlatformGroup[] = [];
	for (const entry of platforms) {
		const group = groupForPlatform({
			id: entry.platform.id,
			family: entry.platform.platform_family?.name ?? null,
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

	let developer: string | null = null;
	let publisher: string | null = null;
	for (const entry of payload.involved_companies ?? []) {
		if (entry.developer && !developer) developer = entry.company.name;
		if (entry.publisher && !publisher) publisher = entry.company.name;
	}

	const columns: MappedGameColumns = {
		igdbId: payload.id,
		title: payload.name,
		year,
		summary: payload.summary?.trim() || null,
		coverUrl: imageId
			? `https://images.igdb.com/igdb/image/upload/t_cover_big/${imageId}.jpg`
			: null,
		releaseDate,
		popularity: payload.popularity ?? 0,
		platforms: uniquePlatformGroups(payload.platforms),
		developer,
		publisher,
		adultsOnly: isEsrbAdultsOnly(ageRatings),
		browseable: payload.version_parent == null,
	};

	return { columns, detailPayload };
}
