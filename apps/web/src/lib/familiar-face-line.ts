export type FamiliarFace = {
	id: number;
	name: string;
	role: string;
	profilePath: string | null;
	count: number;
	seen: {
		kind: "movie" | "tv";
		tmdbId: number;
		title: string;
		posterPath: string | null;
	}[];
};

/** "From Arrival, Prisoners and 3 more in your diary" */
export function familiarFaceLine(face: FamiliarFace): string {
	const named = face.seen.slice(0, 2).map((title) => title.title);
	const more = face.count - named.length;
	if (named.length === 0) {
		return `In ${face.count} ${face.count === 1 ? "title" : "titles"} from your diary`;
	}
	const titles =
		more > 0 ? `${named.join(", ")} and ${more} more` : named.join(" and ");
	return `From ${titles} in your diary`;
}
