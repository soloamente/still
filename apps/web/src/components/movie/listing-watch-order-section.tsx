"use client";

import { cn } from "@still/ui/lib/utils";
import { Check } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CataloguePosterGroup } from "@/components/catalogue/catalogue-poster-group";
import { CataloguePosterTile } from "@/components/catalogue/catalogue-poster-tile";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import {
	type SegmentedPillOption,
	SegmentedPillToolbar,
} from "@/components/ui/segmented-pill-toolbar";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { CONTINUE_WATCHING_RAIL_SCROLL_CLASSNAME } from "@/lib/catalogue-poster-hover";
import {
	HOME_LOBBY_SCROLL_FADE_LEFT_CLASSNAME,
	HOME_LOBBY_SCROLL_FADE_RIGHT_CLASSNAME,
} from "@/lib/home-lobby-catalogue-layout";
import {
	type FranchiseEntry,
	type FranchiseOrderKind,
	type FranchiseResponse,
	franchiseEntryKey,
	normalizeFranchiseResponse,
	orderedFranchiseEntries,
} from "@/lib/listing-franchise";
import {
	announceMovieDetailSectionsChanged,
	MOVIE_DETAIL_SECTION,
} from "@/lib/movie-detail-sections";
import { useHorizontalScrollFades } from "@/lib/use-horizontal-scroll-fades";

const ORDER_LABEL: Record<FranchiseOrderKind, string> = {
	release: "Release",
	saga: "Saga order",
	chronological: "Chronological",
	intended: "Author's intended",
};

const EMPTY_RESPONSE: FranchiseResponse = { groups: [], seenKeys: [] };

type LoadState =
	| { status: "loading" }
	| { status: "ready"; data: FranchiseResponse };

async function fetchFranchise(
	listingKind: "movie" | "tv",
	tmdbId: number,
): Promise<FranchiseResponse> {
	const id = String(tmdbId);
	const res =
		listingKind === "movie"
			? await api.api.movies({ id }).franchise.get()
			: await api.api.tv({ id }).franchise.get();
	if (res.error) return EMPTY_RESPONSE;
	return normalizeFranchiseResponse(res.data);
}

export type ListingWatchOrderSectionProps = {
	listingKind: "movie" | "tv";
	tmdbId: number;
};

/**
 * About-tab **Watch order** — the franchise's other entries with switchable
 * orders. Renders nothing when the title has no franchise.
 * Spec: `docs/superpowers/specs/2026-12-02-franchise-watch-order-design.md`.
 */
export function ListingWatchOrderSection({
	listingKind,
	tmdbId,
}: ListingWatchOrderSectionProps) {
	const [state, setState] = useState<LoadState>({ status: "loading" });

	useEffect(() => {
		let cancelled = false;
		setState({ status: "loading" });
		fetchFranchise(listingKind, tmdbId)
			.then((data) => {
				if (!cancelled) setState({ status: "ready", data });
			})
			.catch(() => {
				if (!cancelled) setState({ status: "ready", data: EMPTY_RESPONSE });
			});
		return () => {
			cancelled = true;
		};
	}, [listingKind, tmdbId]);

	if (state.status !== "ready" || state.data.groups.length === 0) return null;

	return (
		<WatchOrderBody
			key={`${listingKind}:${tmdbId}`}
			data={state.data}
			currentKey={franchiseEntryKey(listingKind, tmdbId)}
		/>
	);
}

function WatchOrderBody({
	data,
	currentKey,
}: {
	data: FranchiseResponse;
	currentKey: string;
}) {
	const { data: session } = authClient.useSession();
	const [groupId, setGroupId] = useState(data.groups[0]?.id ?? "");
	const [orderKind, setOrderKind] = useState<FranchiseOrderKind>("release");
	const group = data.groups.find((g) => g.id === groupId) ?? data.groups[0];
	const order =
		group?.orders.find((o) => o.kind === orderKind) ?? group?.orders[0];

	const entries = useMemo(
		() => (group && order ? orderedFranchiseEntries(group, order) : []),
		[group, order],
	);
	const seen = useMemo(() => new Set(data.seenKeys), [data.seenKeys]);

	// Let the right-rail legend list (and later drop) the optional entry.
	useEffect(() => {
		announceMovieDetailSectionsChanged();
		return () => {
			queueMicrotask(announceMovieDetailSectionsChanged);
		};
	}, []);

	if (!group || !order) return null;

	const seenCount = group.entries.filter((e) =>
		seen.has(franchiseEntryKey(e.kind, e.tmdbId)),
	).length;
	const groupOptions: SegmentedPillOption<string>[] = data.groups.map((g) => ({
		id: g.id,
		label: g.name,
	}));
	const orderOptions: SegmentedPillOption<FranchiseOrderKind>[] =
		group.orders.map((o) => ({ id: o.kind, label: ORDER_LABEL[o.kind] }));

	return (
		<MovieDetailBodySection
			id={MOVIE_DETAIL_SECTION.watchOrder}
			title="Watch order"
			subtitle={
				session?.user
					? `You've seen ${seenCount} of ${group.entries.length}.`
					: `${group.entries.length} titles in ${group.name}.`
			}
			className="pt-2 pb-2"
		>
			<div className="flex flex-col items-center gap-3">
				{groupOptions.length > 1 ? (
					<SegmentedPillToolbar
						layoutId="watch-order-group"
						aria-label="Franchise"
						value={group.id}
						onChange={(next) => {
							setGroupId(next);
							setOrderKind("release");
						}}
						options={groupOptions}
						compact
					/>
				) : null}
				{orderOptions.length > 1 ? (
					<SegmentedPillToolbar
						layoutId="watch-order-kind"
						aria-label="Watch order"
						value={order.kind}
						onChange={setOrderKind}
						options={orderOptions}
					/>
				) : null}
				{order.note ? (
					<p className="text-balance text-center text-muted-foreground text-sm">
						{order.note}
					</p>
				) : null}
			</div>
			<WatchOrderRail
				entries={entries}
				currentKey={currentKey}
				seen={seen}
				railKey={`${group.id}:${order.kind}`}
			/>
		</MovieDetailBodySection>
	);
}

function WatchOrderRail({
	entries,
	currentKey,
	seen,
	railKey,
}: {
	entries: readonly FranchiseEntry[];
	currentKey: string;
	seen: ReadonlySet<string>;
	railKey: string;
}) {
	const scrollRef = useRef<HTMLDivElement>(null);
	const { showStartFade, showEndFade } = useHorizontalScrollFades(
		scrollRef,
		entries.length > 0,
		railKey,
	);

	// Bring the current title into view horizontally (never scroll the page).
	useEffect(() => {
		const scroller = scrollRef.current;
		if (!scroller || !railKey) return;
		const current = scroller.querySelector<HTMLElement>(
			"[data-watch-order-current]",
		);
		if (!current) {
			scroller.scrollLeft = 0;
			return;
		}
		const target =
			current.offsetLeft - (scroller.clientWidth - current.offsetWidth) / 2;
		scroller.scrollLeft = Math.max(0, target);
	}, [railKey]);

	return (
		<div className="relative mt-5 min-w-0 overflow-hidden">
			<div
				aria-hidden
				className={cn(
					HOME_LOBBY_SCROLL_FADE_LEFT_CLASSNAME,
					"transition-opacity duration-200 motion-reduce:transition-none",
					showStartFade ? "opacity-100" : "opacity-0",
				)}
			/>
			<div
				aria-hidden
				className={cn(
					HOME_LOBBY_SCROLL_FADE_RIGHT_CLASSNAME,
					"transition-opacity duration-200 motion-reduce:transition-none",
					showEndFade ? "opacity-100" : "opacity-0",
				)}
			/>
			<div
				ref={scrollRef}
				className={CONTINUE_WATCHING_RAIL_SCROLL_CLASSNAME}
				data-lenis-prevent-horizontal
			>
				<CataloguePosterGroup className="mx-auto flex w-max gap-3 px-1">
					{entries.map((entry, index) => (
						<WatchOrderTile
							key={franchiseEntryKey(entry.kind, entry.tmdbId)}
							entry={entry}
							position={index + 1}
							isCurrent={
								franchiseEntryKey(entry.kind, entry.tmdbId) === currentKey
							}
							isSeen={seen.has(franchiseEntryKey(entry.kind, entry.tmdbId))}
						/>
					))}
				</CataloguePosterGroup>
			</div>
		</div>
	);
}

function WatchOrderTile({
	entry,
	position,
	isCurrent,
	isSeen,
}: {
	entry: FranchiseEntry;
	position: number;
	isCurrent: boolean;
	isSeen: boolean;
}) {
	const meta = [
		entry.date ? entry.date.slice(0, 4) : "TBA",
		entry.kind === "tv" ? "Series" : "Film",
	].join(" · ");

	return (
		<div
			className="relative flex w-[8.25rem] shrink-0 flex-col gap-2 sm:w-36"
			{...(isCurrent ? { "data-watch-order-current": "" } : {})}
		>
			<CataloguePosterTile
				// The page hero already owns this title's view-transition name;
				// `drawer` keeps the current tile from claiming it a second time.
				surface={isCurrent ? "drawer" : "home"}
				listingKind={entry.kind}
				tmdbId={entry.tmdbId}
				title={entry.title}
				hoverEffect="elevation"
				posterUrl={
					entry.posterPath
						? `https://image.tmdb.org/t/p/w342${entry.posterPath}`
						: null
				}
			/>
			<span
				aria-hidden
				className={cn(
					"pointer-events-none absolute top-2 left-2 z-10 flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 font-semibold text-xs tabular-nums",
					isCurrent
						? "bg-primary text-primary-foreground"
						: "bg-background/85 text-foreground",
				)}
			>
				{position}
			</span>
			{isSeen ? (
				<span
					role="img"
					aria-label="Seen"
					className="pointer-events-none absolute top-2 right-2 z-10 flex size-6 items-center justify-center rounded-full bg-background/85 text-foreground"
				>
					<Check className="size-3.5" strokeWidth={3} />
				</span>
			) : null}
			<div className="flex min-w-0 flex-col gap-1 px-0.5">
				<p className="truncate font-semibold text-foreground text-sm leading-tight">
					<span className="sr-only">{`${position}. `}</span>
					{entry.title}
				</p>
				<p
					className={cn(
						"truncate text-[0.7rem] leading-none",
						isCurrent
							? "font-semibold text-foreground"
							: "text-muted-foreground",
					)}
				>
					{isCurrent ? `You're here · ${meta}` : meta}
				</p>
			</div>
		</div>
	);
}
