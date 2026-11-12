export function gameCommunityScore(
	logs: readonly { visibility: string; rating: number | null }[],
): { averageRating: number | null; ratingsCount: number } {
	const ratings = logs
		.filter((log) => log.visibility === "public" && log.rating !== null)
		.map((log) => log.rating as number);
	if (ratings.length === 0) return { averageRating: null, ratingsCount: 0 };
	const tenths =
		ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
	return { averageRating: tenths / 10, ratingsCount: ratings.length };
}
