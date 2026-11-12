export type ListKind = "movies" | "games";
export type ListItemKind = "movie" | "tv" | "game";

export function canAddToList(kind: ListKind, item: ListItemKind): boolean {
	if (kind === "games") return item === "game";
	return item === "movie" || item === "tv";
}
