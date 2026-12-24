/**
 * Profile category (**Movies & TV · Games**) URL state. Games keeps its own
 * params so switching back to Movies & TV restores that lobby untouched.
 * Spec: `docs/superpowers/specs/2026-12-16-profile-games-category-design.md`.
 */

export type ProfileCategory = "screen" | "games";
export type ProfileGamesTab = "games" | "reviews" | "lists" | "wishlist";
export type ProfileGamesOrder = "latest" | "earliest" | "title";
export type ProfileGamesStatus = "all" | "playing" | "finished" | "dropped";

export interface ProfileGamesState {
	tab: ProfileGamesTab;
	order: ProfileGamesOrder;
	status: ProfileGamesStatus;
}

export const PROFILE_CATEGORY_PARAM = "category";
const GAMES_TAB_PARAM = "gamesTab";
const GAME_ORDER_PARAM = "gameOrder";
const GAME_STATUS_PARAM = "gameStatus";

export function parseProfileCategory(raw: string | null): ProfileCategory {
	return raw === "games" ? "games" : "screen";
}

export function parseProfileGamesTab(raw: string | null): ProfileGamesTab {
	if (raw === "reviews" || raw === "lists" || raw === "wishlist") return raw;
	return "games";
}

export function parseProfileGamesOrder(raw: string | null): ProfileGamesOrder {
	if (raw === "earliest" || raw === "title") return raw;
	return "latest";
}

export function parseProfileGamesStatus(
	raw: string | null,
): ProfileGamesStatus {
	if (raw === "playing" || raw === "finished" || raw === "dropped") return raw;
	return "all";
}

export function parseProfileGamesState(
	params: Pick<URLSearchParams, "get">,
): ProfileGamesState {
	return {
		tab: parseProfileGamesTab(params.get(GAMES_TAB_PARAM)),
		order: parseProfileGamesOrder(params.get(GAME_ORDER_PARAM)),
		status: parseProfileGamesStatus(params.get(GAME_STATUS_PARAM)),
	};
}

/**
 * Next query string for a category / Games change. Defaults are dropped so
 * URLs stay short; Movies & TV params are kept as they are.
 */
export function buildProfileCategorySearch(
	current: string,
	category: ProfileCategory,
	games: ProfileGamesState,
): string {
	const params = new URLSearchParams(current);
	const setOrDrop = (key: string, value: string, fallback: string) => {
		if (value === fallback) params.delete(key);
		else params.set(key, value);
	};
	setOrDrop(PROFILE_CATEGORY_PARAM, category, "screen");
	if (category === "games") {
		setOrDrop(GAMES_TAB_PARAM, games.tab, "games");
		setOrDrop(GAME_ORDER_PARAM, games.order, "latest");
		setOrDrop(GAME_STATUS_PARAM, games.status, "all");
	} else {
		params.delete(GAMES_TAB_PARAM);
		params.delete(GAME_ORDER_PARAM);
		params.delete(GAME_STATUS_PARAM);
	}
	const search = params.toString();
	return search ? `?${search}` : "";
}
