/**
 * Today's pick lives in the tab's session storage, which the server cannot
 * read. This cookie is a hint so `/home` centres the right card in its first
 * paint instead of swapping once the browser takes over. It holds the day and a
 * TMDb id, nothing about the patron, and is only ever compared with their own
 * suggestions.
 */
const COOKIE_NAMES = {
	movie: "still-today-pick",
	tv: "still-today-pick-tv",
} as const;

type TodayPickMedia = keyof typeof COOKIE_NAMES;

const ONE_DAY_SECONDS = 86_400;

export function todayPickCookieName(media: TodayPickMedia): string {
	return COOKIE_NAMES[media];
}

export function todayPickCookie(
	media: TodayPickMedia,
	dayKey: string,
	tmdbId: number,
): string {
	return `${COOKIE_NAMES[media]}=${dayKey}.${tmdbId}; path=/; max-age=${ONE_DAY_SECONDS}; samesite=lax`;
}

/** The pick for `dayKey`, or `null` for another day or anything malformed. */
export function parseTodayPickCookie(
	value: string | undefined,
	dayKey: string,
): number | null {
	const [day, id, ...rest] = value?.split(".") ?? [];
	if (rest.length > 0 || day !== dayKey || !id || !/^\d+$/.test(id))
		return null;
	const tmdbId = Number(id);
	return Number.isSafeInteger(tmdbId) && tmdbId > 0 ? tmdbId : null;
}
