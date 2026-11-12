import {
	canAddToList,
	type ListItemKind,
	type ListKind,
} from "./game-list-kind";

/** List create accepts `movies` (default) or `games`; system lists stay movies-only. */
export function resolveListKindOnCreate(
	kind: unknown,
	systemKind: string | null,
): ListKind {
	if (systemKind != null) return "movies";
	return kind === "games" ? "games" : "movies";
}

/** Refuse changing list kind after creation. */
export function assertListKindImmutable(
	existingKind: ListKind,
	nextKind: unknown,
): string | null {
	if (nextKind === undefined) return null;
	if (nextKind !== "movies" && nextKind !== "games") {
		return "Invalid list kind";
	}
	if (nextKind !== existingKind) {
		return "List kind cannot be changed";
	}
	return null;
}

export function listItemKindFromAddBody(body: {
	movieId?: number;
	tvId?: number;
	gameId?: number;
}): ListItemKind | null {
	const parts =
		(body.movieId != null ? 1 : 0) +
		(body.tvId != null ? 1 : 0) +
		(body.gameId != null ? 1 : 0);
	if (parts !== 1) return null;
	if (body.gameId != null) return "game";
	if (body.tvId != null) return "tv";
	return "movie";
}

export function validateListItemForKind(
	listKind: ListKind,
	itemKind: ListItemKind,
): string | null {
	if (!canAddToList(listKind, itemKind)) {
		return "That title does not belong on this list";
	}
	return null;
}
