export type GameCatalogueSlice = "popular" | "latest" | "upcoming";

export type GameCatalogueRow = {
	igdbId: number;
	popularity: number;
	releaseDate: string | null;
};

export function isEsrbAdultsOnly(
	ratings: readonly { board: string; label: string }[],
): boolean {
	return ratings.some(
		(rating) => rating.board === "ESRB" && rating.label === "AO",
	);
}

function time(releaseDate: string | null): number | null {
	if (!releaseDate) return null;
	const value = Date.parse(releaseDate);
	return Number.isNaN(value) ? null : value;
}

export function sortGames(
	slice: GameCatalogueSlice,
	games: readonly GameCatalogueRow[],
	now: Date,
): GameCatalogueRow[] {
	const nowMs = now.getTime();
	if (slice === "popular") {
		return [...games].sort(
			(a, b) => b.popularity - a.popularity || a.igdbId - b.igdbId,
		);
	}
	if (slice === "latest") {
		return games
			.filter((game) => {
				const released = time(game.releaseDate);
				return released !== null && released <= nowMs;
			})
			.sort((a, b) => (time(b.releaseDate) ?? 0) - (time(a.releaseDate) ?? 0));
	}
	return games
		.filter((game) => {
			const released = time(game.releaseDate);
			return released !== null && released > nowMs;
		})
		.sort((a, b) => (time(a.releaseDate) ?? 0) - (time(b.releaseDate) ?? 0));
}
