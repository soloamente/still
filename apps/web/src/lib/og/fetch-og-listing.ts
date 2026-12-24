import {
	cardFromGame,
	cardFromMovie,
	cardFromPerson,
	cardFromTv,
	type OgCardData,
} from "@/lib/og/og-catalogue-card";
import { serverApi } from "@/lib/server-api";

/**
 * Card data for the generated share cards. Each fetcher returns `null` when the item
 * can't be loaded, so the route falls back to the branded default card.
 */

async function load<T>(
	request: () => Promise<{ data: unknown }>,
	map: (raw: unknown) => T | null,
): Promise<T | null> {
	try {
		return map((await request()).data);
	} catch {
		return null;
	}
}

export async function fetchOgMovieCard(id: string): Promise<OgCardData | null> {
	const api = await serverApi();
	return load(() => api.api.movies({ id }).get(), cardFromMovie);
}

export async function fetchOgTvCard(id: string): Promise<OgCardData | null> {
	const api = await serverApi();
	return load(() => api.api.tv({ id }).get(), cardFromTv);
}

export async function fetchOgGameCard(id: string): Promise<OgCardData | null> {
	const api = await serverApi();
	return load(() => api.api.games({ id }).get(), cardFromGame);
}

export async function fetchOgPersonCard(
	id: string,
): Promise<OgCardData | null> {
	const api = await serverApi();
	return load(() => api.api.people({ id }).get(), cardFromPerson);
}
