export type GameLogStatus = "playing" | "finished" | "dropped";
export type GameLibraryAction = "log" | "wishlist" | "remove-log";

export function steamMinutesToHours(minutes: number): number {
	return Math.round((minutes / 60) * 10) / 10;
}

export function nextLibraryState(
	action: GameLibraryAction,
	state: { hasLog: boolean; hasWishlist: boolean },
): { hasLog: boolean; hasWishlist: boolean } {
	if (action === "log") return { hasLog: true, hasWishlist: false };
	if (action === "wishlist") {
		if (state.hasLog) return { hasLog: true, hasWishlist: false };
		return { hasLog: false, hasWishlist: true };
	}
	return { hasLog: false, hasWishlist: false };
}

export function filterGameLogsByStatus<T extends { status: GameLogStatus }>(
	logs: readonly T[],
	status: GameLogStatus | "all",
): T[] {
	if (status === "all") return [...logs];
	return logs.filter((log) => log.status === status);
}
