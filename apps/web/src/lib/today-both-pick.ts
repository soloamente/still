export type ScoredHeroCandidate = {
	tmdbId: number;
	mediaKind: "movie" | "tv";
	score: number;
};

export type SeriesHeroGate = "ready" | "few-shows" | "thin-pool";

function rank(
	rows: readonly ScoredHeroCandidate[],
	skipped: ReadonlySet<string>,
): ScoredHeroCandidate | null {
	const sorted = [...rows].sort((a, b) => b.score - a.score);
	return (
		sorted.find((row) => !skipped.has(`${row.mediaKind}:${row.tmdbId}`)) ?? null
	);
}

export function pickBothHero(input: {
	films: readonly ScoredHeroCandidate[];
	series: readonly ScoredHeroCandidate[];
	seriesGate: SeriesHeroGate;
	skipped: readonly { tmdbId: number; mediaKind: "movie" | "tv" }[];
}): ScoredHeroCandidate | null {
	const skipped = new Set(
		input.skipped.map((row) => `${row.mediaKind}:${row.tmdbId}`),
	);
	const film = rank(input.films, skipped);
	const show =
		input.seriesGate === "ready" ? rank(input.series, skipped) : null;
	if (!film) return show;
	if (!show) return film;
	if (show.score > film.score) return show;
	return film;
}
