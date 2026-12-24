"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import {
	buildListsLobbyHref,
	type ListsLobbyKind,
	parseListsLobbyKind,
} from "@/lib/lists-lobby-kind";
import { listsLobbyHrefForPath } from "@/lib/saved-page";

const CHIPS: readonly { id: ListsLobbyKind; label: string; title: string }[] = [
	{
		id: "movies",
		label: "Movies",
		title: "Film and show lists",
	},
	{
		id: "games",
		label: "Games",
		title: "Game lists",
	},
];

/** Right-side Movies · Games pill on `/lists` (default Movies). */
export function ListsCatalogKindChips() {
	const searchParams = useSearchParams();
	const router = useRouter();
	const pathname = usePathname();
	const kind = parseListsLobbyKind(searchParams.get("kind"));
	const order = searchParams.get("order");

	return (
		<SegmentedPillToolbar
			layoutId="lists-catalog-kind-pill"
			aria-label="List catalogue"
			value={kind}
			onChange={(next) => {
				router.push(
					listsLobbyHrefForPath(
						buildListsLobbyHref({
							kind: next,
							order: order ?? undefined,
						}),
						pathname,
					),
					{ scroll: false },
				);
			}}
			options={CHIPS}
			compact
			className="shrink-0"
		/>
	);
}
