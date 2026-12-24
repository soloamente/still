"use client";

import { buttonVariants } from "@still/ui/components/button";
import { ClapperboardGlyph18 } from "@still/ui/icons/nucleo-ui/ClapperboardGlyph18";
import { EyeGlyph18 } from "@still/ui/icons/nucleo-ui/EyeGlyph18";
import { XmarkGlyph18 } from "@still/ui/icons/nucleo-ui/XmarkGlyph18";
import { cn } from "@still/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { SuggestionCardButtons } from "@/components/home/suggestion-card-buttons";
import { SuggestionCards } from "@/components/home/suggestion-cards";
import { SuggestionEyebrow } from "@/components/home/suggestion-eyebrow";
import { useQuickLog } from "@/components/log/quick-log-sheet";
import {
	WatchlistRegionAction,
	watchlistRegionGuidanceCopy,
	watchlistRegionNeedsGuidance,
} from "@/components/watchlist/watchlist-region-action";
import { formatDayKey, pickDailySpotlight } from "@/lib/daily-pick";
import { neighbourAfterRemoval } from "@/lib/hero-card-order";
import { readViewerTimeZone } from "@/lib/home-leaderboard-period";
import { trackSenseProductEvent } from "@/lib/sense-product-analytics";
import {
	fetchListingTitleLogoPath,
	fetchListingTrailer,
} from "@/lib/suggestion-extras";
import { nearbySuggestionIds } from "@/lib/suggestion-item";
import { tmdbLogoUrlFromPath } from "@/lib/tmdb-logo-url";
import { useHeroCardOrder } from "@/lib/use-hero-card-order";
import { useLoadedById } from "@/lib/use-loaded-by-id";
import { useTrackImpressionOnce } from "@/lib/use-track-impression-once";
import {
	readWatchTonightDayPin,
	writeWatchTonightDayPin,
} from "@/lib/watch-tonight-day-pin";
import {
	tonightEyebrow,
	visibleTonightPicks,
	type WatchlistTonightHeroPayload,
	type WatchlistTonightHeroPick,
} from "@/lib/watchlist-tonight-hero-types";

type WatchlistHeroAction =
	| "pick_another"
	| "open_detail"
	| "quick_log"
	| "retry";

function trackWatchlistHeroAction(
	action: WatchlistHeroAction,
	pick: WatchlistTonightHeroPick | null,
): void {
	trackSenseProductEvent("watchlist.hero_action", {
		action,
		listingKind: pick?.listingKind ?? null,
		tmdbId: pick?.tmdbId ?? null,
		reasonKind: pick?.tonightReasonKind ?? null,
	});
}

function WatchlistTonightHeroEmpty({
	failed,
	onRetry,
}: {
	failed: boolean;
	onRetry: () => void;
}) {
	return (
		<section
			aria-label="Watch tonight"
			className="flex min-w-0 flex-col items-center gap-5 rounded-[2rem] bg-card px-6 py-10 text-center sm:px-10"
		>
			{failed ? (
				<>
					<div className="flex flex-col gap-2">
						<p className="font-semibold text-foreground text-lg tracking-tight">
							Couldn&apos;t load tonight&apos;s pick
						</p>
						<p className="text-muted-foreground text-sm">
							Try again in a moment.
						</p>
					</div>
					<button
						type="button"
						className={buttonVariants({ variant: "secondary", size: "pill" })}
						onClick={onRetry}
					>
						Try again
					</button>
				</>
			) : (
				<>
					<div className="flex flex-col gap-2">
						<p className="font-semibold text-foreground text-lg tracking-tight">
							Nothing lined up yet
						</p>
						<p className="max-w-prose text-pretty text-muted-foreground text-sm leading-relaxed">
							Save a few titles and we&apos;ll line up tonight&apos;s pick here.
						</p>
					</div>
					<Link
						href="/home"
						className={cn(
							buttonVariants({ variant: "secondary", size: "pill" }),
							"inline-flex",
						)}
					>
						Browse films and shows
					</Link>
				</>
			)}
		</section>
	);
}

/** Logo and trailer for one card, kept as `null` when TMDb has none. */
async function loadTonightExtras(pick: WatchlistTonightHeroPick) {
	const [logoPath, trailer] = await Promise.all([
		fetchListingTitleLogoPath(pick.listingKind, pick.tmdbId),
		fetchListingTrailer(pick.listingKind, pick.tmdbId),
	]);
	return {
		logoUrl: tmdbLogoUrlFromPath(logoPath, "w500"),
		trailer: trailer
			? { key: trailer.trailerKey, site: trailer.trailerSite }
			: null,
	};
}

/**
 * Tonight's pick and the next best saves, as the same row of wide cards as
 * `/home`. One title a day is centred first; "Not tonight" puts a save off
 * until tomorrow.
 */
export function WatchlistTonightHero({
	initial,
	viewerUserId = "",
	initialPickId = null,
}: {
	initial: WatchlistTonightHeroPayload;
	/** Seeds the daily pick, so the server and the browser agree on it. */
	viewerUserId?: string;
	/** Today's pick worked out on the server, centred in the first paint. */
	initialPickId?: number | null;
}) {
	const router = useRouter();
	const openQuickLog = useQuickLog((s) => s.open);
	const { pool } = initial;
	const [loggedCardIds, setLoggedCardIds] = useState<readonly number[]>([]);
	const [skippedIds, setSkippedIds] = useState<readonly number[]>([]);
	const [pickId, setPickId] = useState(initialPickId);
	const [chosenId, setChosenId] = useState<number | null>(null);
	const [patronMoved, setPatronMoved] = useState(false);

	const picks = useMemo(
		() => visibleTonightPicks(pool, loggedCardIds, skippedIds),
		[loggedCardIds, pool, skippedIds],
	);
	const ids = picks.map((pick) => pick.card.id);
	const tonight = picks.find((pick) => pick.tmdbId === pickId) ?? null;
	const activeId =
		chosenId != null && ids.includes(chosenId)
			? chosenId
			: (tonight?.card.id ?? ids[0] ?? null);
	const order = useHeroCardOrder({ ids, activeId, patronMoved });
	const pickById = useMemo(
		() => new Map(pool.map((pick) => [pick.card.id, pick])),
		[pool],
	);
	const active = activeId == null ? null : (pickById.get(activeId) ?? null);

	const extras = useLoadedById(
		nearbySuggestionIds(order, activeId, 1),
		async (id) => {
			const pick = pickById.get(id);
			return pick ? loadTonightExtras(pick) : null;
		},
	);
	const items = useMemo(
		() => picks.map((pick) => ({ ...pick.card, ...extras.get(pick.card.id) })),
		[extras, picks],
	);

	/** Works out today's pick with these saves put off, and remembers both. */
	const settlePick = (nextSkippedIds: readonly number[]) => {
		const dayKey = formatDayKey(readViewerTimeZone());
		const pinnedId =
			readWatchTonightDayPin(window.localStorage, dayKey)?.tmdbId ?? null;
		const nextPickId = pickDailySpotlight({
			rankedIds: pool.map((pick) => pick.tmdbId),
			dayKey,
			userId: viewerUserId,
			surface: "watchlist",
			skippedIds: [...nextSkippedIds],
			pinnedId,
		});
		setSkippedIds(nextSkippedIds);
		setPickId(nextPickId);
		if (viewerUserId === "" || nextPickId == null) return;
		writeWatchTonightDayPin(window.localStorage, {
			dayKey,
			tmdbId: nextPickId,
			skippedIds: [...nextSkippedIds],
		});
	};
	const settlePickRef = useRef(settlePick);
	settlePickRef.current = settlePick;

	// Saves put off earlier today live in this browser, so they apply after the first paint.
	useEffect(() => {
		if (pool.length === 0) return;
		const dayKey = formatDayKey(readViewerTimeZone());
		const pin = readWatchTonightDayPin(window.localStorage, dayKey);
		settlePickRef.current(pin?.skippedIds ?? []);
	}, [pool]);

	useTrackImpressionOnce(
		"watchlist.hero_viewed",
		{
			has_pick: active != null,
			reason_kind: active?.tonightReasonKind ?? null,
			pool_size: pool.length,
		},
		!initial.failed,
	);

	if (initial.failed) {
		return (
			<WatchlistTonightHeroEmpty
				failed
				onRetry={() => {
					trackWatchlistHeroAction("retry", null);
					router.refresh();
				}}
			/>
		);
	}
	if (!active || activeId == null) {
		return <WatchlistTonightHeroEmpty failed={false} onRetry={() => {}} />;
	}

	const leave = (pick: WatchlistTonightHeroPick) => {
		setPatronMoved(true);
		setChosenId(neighbourAfterRemoval(order, pick.card.id));
		settlePick([...new Set([...skippedIds, pick.tmdbId])]);
	};

	const quickLog = (pick: WatchlistTonightHeroPick) => {
		trackWatchlistHeroAction("quick_log", pick);
		const onSuccess = () => {
			setLoggedCardIds((prev) => [...prev, pick.card.id]);
			leave(pick);
		};
		openQuickLog(
			pick.listingKind === "movie"
				? { movieId: pick.tmdbId, onSuccess }
				: { tvId: pick.tmdbId, logScope: "show", onSuccess },
		);
	};

	const openDetail = (id: number) =>
		trackWatchlistHeroAction("open_detail", pickById.get(id) ?? null);

	return (
		<section aria-label="Watch tonight">
			<SuggestionCards
				items={items}
				order={order}
				activeId={activeId}
				label="Picks from your watchlist"
				patronMoved={patronMoved}
				onSettle={(id) => {
					setPatronMoved(true);
					setChosenId(id);
				}}
				onOpen={openDetail}
				renderEyebrow={(id) => {
					const pick = pickById.get(id);
					const text = pick ? tonightEyebrow(pick, pick === tonight) : null;
					return text ? <SuggestionEyebrow>{text}</SuggestionEyebrow> : null;
				}}
				renderActions={(item) => {
					const pick = pickById.get(item.id);
					if (!pick) return null;
					const isShow = pick.listingKind === "tv";
					return (
						<SuggestionCardButtons
							icon={<EyeGlyph18 aria-hidden />}
							label="Quick log"
							onClick={() => quickLog(pick)}
							menu={{
								title: item.title,
								items: [
									...(picks.length > 1
										? [
												{
													label: "Not tonight",
													Icon: XmarkGlyph18,
													onSelect: () => {
														trackWatchlistHeroAction("pick_another", pick);
														leave(pick);
													},
												},
											]
										: []),
									{
										label: isShow ? "Open show page" : "Open film page",
										Icon: ClapperboardGlyph18,
										onSelect: () => {
											openDetail(item.id);
											router.push(item.href as Route);
										},
									},
								],
							}}
						/>
					);
				}}
			/>
			{watchlistRegionNeedsGuidance(initial.region) ? (
				<p className="mt-3 text-pretty text-center text-muted-foreground text-sm">
					{watchlistRegionGuidanceCopy(initial.region ?? null)}{" "}
					<WatchlistRegionAction className="rounded-sm font-medium text-foreground underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:underline">
						Choose region
					</WatchlistRegionAction>
				</p>
			) : null}
		</section>
	);
}
