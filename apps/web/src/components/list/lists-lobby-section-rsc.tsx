import { buttonVariants } from "@still/ui/components/button";
import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import { Suspense } from "react";

import { LobbyCatalogChipFallback } from "@/components/app/lobby-suspense-fallbacks";
import { ListsCatalogKindChips } from "@/components/list/lists-catalog-kind-chips";
import { ListsCatalogOrderChips } from "@/components/list/lists-catalog-order-chips";
import { ListsLobbyCatalogue } from "@/components/list/lists-lobby-catalogue";
import { ListsNewListButton } from "@/components/list/lists-new-list-button";
import { HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME } from "@/lib/home-lobby-catalogue-layout";
import { toListBoardRow } from "@/lib/list-board-row";
import {
	filterListsLobbyByKind,
	type ListsLobbyKind,
} from "@/lib/lists-lobby-kind";
import {
	type ListsLobbyOrder,
	listBoardRowToLobbySeed,
	sortListsLobbyRows,
} from "@/lib/lists-lobby-order";
import { serverApi } from "@/lib/server-api";

function ListsLobbyEmpty({ listKind }: { listKind?: ListsLobbyKind }) {
	return (
		<div className="flex min-h-0 flex-1 flex-col items-center justify-center px-1 py-10 sm:px-4 sm:py-16">
			<div
				className="flex w-full max-w-md flex-col items-center gap-5 rounded-[2rem] bg-background px-6 py-12 text-center sm:px-10 sm:py-14"
				role="status"
			>
				<div className="flex flex-col gap-2">
					<p className="font-sans font-semibold text-foreground text-lg tracking-tight">
						No lists yet
					</p>
					<p className="text-pretty text-muted-foreground text-sm leading-relaxed">
						Group titles into a list — a genre lane, a year, a shared canon —
						then open it from here.
					</p>
				</div>
				<ListsNewListButton
					label="Create your first list"
					listKind={listKind}
				/>
				<Link
					href="/home"
					className={cn(
						buttonVariants({
							variant: "ghost",
							size: "pill",
						}),
						"min-h-11",
					)}
				>
					Browse films and shows
				</Link>
			</div>
		</div>
	);
}

const LISTS_SECTION_CLASSNAME = cn(
	HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
	"overflow-visible",
);

/**
 * The patron's lists lobby card — order + kind chips, then the cover wall.
 * Shared by `/lists` and the **Lists** section of `/saved`.
 */
export async function ListsLobbySectionRsc({
	signedIn,
	order,
	kind,
	monochromePeersOnHover,
}: {
	signedIn: boolean;
	order: ListsLobbyOrder;
	kind: ListsLobbyKind;
	monochromePeersOnHover: boolean;
}) {
	// Guests browse an empty lobby — do not hit `/api/lists/me`.
	if (!signedIn) {
		return (
			<section className={LISTS_SECTION_CLASSNAME}>
				<ListsLobbyEmpty />
			</section>
		);
	}

	const api = await serverApi();
	const mineRes = await api.api.lists.me.get().catch(() => ({ data: [] }));
	const raw = ((mineRes.data as unknown[]) ?? []).map(toListBoardRow);
	const lobbyRows = sortListsLobbyRows(
		filterListsLobbyByKind(raw, kind),
		order,
	);
	const seeds = lobbyRows.map(listBoardRowToLobbySeed);

	return (
		<section className={LISTS_SECTION_CLASSNAME}>
			{raw.length > 0 ? (
				<div className="flex shrink-0 items-center justify-between gap-2">
					<Suspense fallback={<LobbyCatalogChipFallback />}>
						<ListsCatalogOrderChips />
					</Suspense>
					<div className="flex shrink-0 items-center gap-2">
						<Suspense fallback={<LobbyCatalogChipFallback />}>
							<ListsCatalogKindChips />
						</Suspense>
						<ListsNewListButton listKind={kind} />
					</div>
				</div>
			) : null}

			{seeds.length === 0 ? (
				<ListsLobbyEmpty listKind={kind} />
			) : (
				<ListsLobbyCatalogue
					monochromePeersOnHover={monochromePeersOnHover}
					seeds={seeds}
					layout="shelf"
				/>
			)}
		</section>
	);
}
