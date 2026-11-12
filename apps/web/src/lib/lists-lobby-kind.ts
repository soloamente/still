import type { ListBoardRow } from "@/lib/list-board-row";

export type ListsLobbyKind = "movies" | "games";

const DEFAULT_KIND: ListsLobbyKind = "movies";

export function parseListsLobbyKind(
	raw: string | null | undefined,
): ListsLobbyKind {
	if (raw === "games") return "games";
	return DEFAULT_KIND;
}

export function buildListsLobbyHref(opts: {
	kind?: ListsLobbyKind;
	order?: string | null;
}): string {
	const params = new URLSearchParams();
	if (opts.kind && opts.kind !== DEFAULT_KIND) {
		params.set("kind", opts.kind);
	}
	if (opts.order && opts.order !== "recently_updated") {
		params.set("order", opts.order);
	}
	const qs = params.toString();
	return qs ? `/lists?${qs}` : "/lists";
}

export function filterListsLobbyByKind(
	rows: ListBoardRow[],
	kind: ListsLobbyKind,
): ListBoardRow[] {
	return rows.filter((row) => (row.kind ?? "movies") === kind);
}
