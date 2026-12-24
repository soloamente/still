"use client";

import { Button } from "@still/ui/components/button";
import { cn } from "@still/ui/lib/utils";
import { Check, Loader2, Lock } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { stillApiOrigin } from "@/lib/still-api-origin";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

type ViewerState =
	| "ok"
	| "signed_out"
	| "not_connected"
	| "not_owned"
	| "private"
	| "unavailable";

type AchievementItem = {
	apiName: string;
	name: string;
	description: string | null;
	iconUrl: string | null;
	iconGrayUrl: string | null;
	hidden: boolean;
	globalPercent: number | null;
	unlockedAt: string | null;
};

type AchievementsPayload = {
	available: boolean;
	total: number;
	items: AchievementItem[];
	viewer: { state: ViewerState; unlockedCount: number };
};

type Filter = "all" | "unlocked" | "locked";
type Sort = "common" | "rare";

/** Under this share of players, an achievement reads as rare. */
const RARE_PERCENT = 5;
/** Rows shown before "Show all". */
const INITIAL_VISIBLE = 40;

function formatPercent(value: number): string {
	return `${value.toLocaleString(undefined, {
		maximumFractionDigits: value < 10 ? 1 : 0,
	})}%`;
}

function formatUnlockedOn(iso: string): string | null {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime()) || date.getTime() === 0) return null;
	return new Intl.DateTimeFormat(undefined, {
		month: "short",
		day: "numeric",
		year: "numeric",
	}).format(date);
}

/**
 * Achievements tab on a Steam game: every achievement with how many players
 * unlocked it, and — when the viewer's Steam is connected — which they have.
 */
export function GameAchievementsPanel({ gameId }: { gameId: number }) {
	const [data, setData] = useState<AchievementsPayload | null>(null);
	const [failed, setFailed] = useState(false);
	const [filter, setFilter] = useState<Filter>("all");
	const [sort, setSort] = useState<Sort>("common");
	const [showAll, setShowAll] = useState(false);

	useEffect(() => {
		const controller = new AbortController();
		setData(null);
		setFailed(false);
		fetch(`${stillApiOrigin()}/api/games/${gameId}/achievements`, {
			credentials: "include",
			signal: controller.signal,
		})
			.then(async (res) => {
				if (!res.ok) throw new Error(`HTTP ${res.status}`);
				setData((await res.json()) as AchievementsPayload);
			})
			.catch((error: unknown) => {
				if (error instanceof DOMException && error.name === "AbortError") {
					return;
				}
				setFailed(true);
			});
		return () => controller.abort();
	}, [gameId]);

	const tracking = data?.viewer.state === "ok";

	const visibleItems = useMemo(() => {
		if (!data) return [];
		const filtered = data.items.filter((item) => {
			if (!tracking || filter === "all") return true;
			return filter === "unlocked"
				? item.unlockedAt != null
				: item.unlockedAt == null;
		});
		// The server sends most-unlocked first.
		return sort === "rare" ? [...filtered].reverse() : filtered;
	}, [data, filter, sort, tracking]);

	if (failed) {
		return <PanelNote>Couldn't load achievements. Try again later.</PanelNote>;
	}
	if (!data) {
		return (
			<div className="flex justify-center py-20">
				<Loader2
					className="size-5 animate-spin text-muted-foreground"
					aria-label="Loading achievements"
				/>
			</div>
		);
	}
	if (!data.available) {
		return <PanelNote>This game has no Steam achievements.</PanelNote>;
	}

	const shown = showAll ? visibleItems : visibleItems.slice(0, INITIAL_VISIBLE);
	const rareCount = data.items.filter(
		(item) => item.globalPercent != null && item.globalPercent < RARE_PERCENT,
	).length;

	return (
		<MovieDetailBodySection
			title="Achievements"
			subtitle={`${data.total} on Steam · ${rareCount} rare`}
		>
			<div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
				<ViewerProgress data={data} />

				<div className="flex flex-wrap items-center justify-center gap-2 sm:justify-between">
					{tracking ? (
						<SegmentedPillToolbar
							layoutId="game-achievements-filter"
							aria-label="Show achievements"
							value={filter}
							onChange={(next) => {
								setFilter(next);
								setShowAll(false);
							}}
							options={[
								{ id: "all", label: "All" },
								{
									id: "unlocked",
									label: `Unlocked ${data.viewer.unlockedCount}`,
								},
								{
									id: "locked",
									label: `Locked ${data.total - data.viewer.unlockedCount}`,
								},
							]}
						/>
					) : (
						<span />
					)}
					<SegmentedPillToolbar
						layoutId="game-achievements-sort"
						aria-label="Sort achievements"
						value={sort}
						onChange={setSort}
						options={[
							{ id: "common", label: "Most unlocked" },
							{ id: "rare", label: "Rarest" },
						]}
					/>
				</div>

				{shown.length === 0 ? (
					<PanelNote>
						{filter === "unlocked"
							? "Nothing unlocked yet."
							: "You've unlocked every achievement."}
					</PanelNote>
				) : (
					<ul className="grid gap-2 md:grid-cols-2">
						{shown.map((item) => (
							<AchievementRow
								key={item.apiName}
								item={item}
								tracking={tracking}
							/>
						))}
					</ul>
				)}

				{!showAll && visibleItems.length > INITIAL_VISIBLE ? (
					<div className="flex justify-center">
						<Button
							type="button"
							variant="ghost"
							size="pill"
							onClick={() => setShowAll(true)}
							className={cn(
								"h-auto min-h-11 bg-background px-6 py-2.5 font-medium",
								DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
							)}
						>
							Show all {visibleItems.length}
						</Button>
					</div>
				) : null}
			</div>
		</MovieDetailBodySection>
	);
}

function PanelNote({ children }: { children: ReactNode }) {
	return (
		<p className="mx-auto max-w-sm text-balance py-16 text-center text-muted-foreground">
			{children}
		</p>
	);
}

/** The viewer's progress, or why it can't be shown. */
function ViewerProgress({ data }: { data: AchievementsPayload }) {
	const { state, unlockedCount } = data.viewer;

	if (state === "ok") {
		const percent = data.total > 0 ? (unlockedCount / data.total) * 100 : 0;
		return (
			<div className="flex flex-col gap-4 rounded-[2rem] bg-background p-6 sm:flex-row sm:items-center sm:gap-8 sm:p-7">
				<div className="flex items-center gap-3">
					<span className="font-semibold text-4xl tabular-nums leading-none tracking-tight">
						{unlockedCount}
						<span className="text-muted-foreground"> / {data.total}</span>
					</span>
					<span className="text-muted-foreground text-xs leading-tight">
						unlocked
						<br />
						on your Steam
					</span>
				</div>
				<div className="flex min-w-0 flex-1 items-center gap-3">
					<div
						className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-card"
						role="progressbar"
						aria-valuemin={0}
						aria-valuemax={data.total}
						aria-valuenow={unlockedCount}
						aria-label="Achievements unlocked"
					>
						<div
							className="h-full rounded-full bg-foreground transition-[width] duration-500 ease-out motion-reduce:transition-none"
							style={{ width: `${percent}%` }}
						/>
					</div>
					<span className="shrink-0 font-medium text-sm tabular-nums">
						{Math.round(percent)}%
					</span>
				</div>
			</div>
		);
	}

	const notes: Partial<Record<ViewerState, ReactNode>> = {
		not_connected: (
			<>
				Connect Steam to see which of these you've unlocked.{" "}
				<Link
					href="/me/settings/connections"
					className="font-medium text-foreground underline decoration-from-font underline-offset-4"
				>
					Connect Steam
				</Link>
			</>
		),
		not_owned:
			"This game isn't in your Steam library — showing everyone's unlock rates.",
		private:
			"Steam keeps your progress for this game private. Set Game details to Public in your Steam privacy settings to see it here.",
		unavailable: "Steam didn't share your progress right now. Try again later.",
	};
	const note = notes[state];
	if (!note) return null;
	return (
		<p className="text-balance rounded-2xl bg-background px-5 py-4 text-center text-muted-foreground text-sm leading-relaxed">
			{note}
		</p>
	);
}

function AchievementRow({
	item,
	tracking,
}: {
	item: AchievementItem;
	tracking: boolean;
}) {
	const unlocked = item.unlockedAt != null;
	const dimmed = tracking && !unlocked;
	const icon = dimmed ? (item.iconGrayUrl ?? item.iconUrl) : item.iconUrl;
	const rare = item.globalPercent != null && item.globalPercent < RARE_PERCENT;
	const unlockedOn = item.unlockedAt ? formatUnlockedOn(item.unlockedAt) : null;
	const description =
		item.description ?? (item.hidden ? "Hidden until you unlock it" : null);

	return (
		<li className="flex items-start gap-4 rounded-2xl bg-background p-4">
			<span className="relative shrink-0">
				{icon ? (
					// Steam achievement icons are third-party artwork on Steam's CDN.
					// biome-ignore lint/performance/noImgElement: Steam CDN host is not in the Next image config
					<img
						src={tmdbCorsSrc(icon)}
						crossOrigin={tmdbCrossOrigin(icon)}
						alt=""
						width={56}
						height={56}
						loading="lazy"
						className={cn(
							"size-14 rounded-xl bg-card object-cover",
							dimmed && "opacity-60",
						)}
					/>
				) : (
					<span className="block size-14 rounded-xl bg-card" />
				)}
				{tracking ? (
					<span
						className={cn(
							"absolute -right-1.5 -bottom-1.5 flex size-6 items-center justify-center rounded-full ring-4 ring-background",
							unlocked
								? "bg-foreground text-background"
								: "bg-card text-muted-foreground",
						)}
					>
						{unlocked ? (
							<Check className="size-3.5" strokeWidth={3} aria-hidden />
						) : (
							<Lock className="size-3" strokeWidth={2.5} aria-hidden />
						)}
						<span className="sr-only">{unlocked ? "Unlocked" : "Locked"}</span>
					</span>
				) : null}
			</span>
			<div className="min-w-0 flex-1">
				<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
					<p
						className={cn(
							"text-pretty font-medium leading-snug",
							dimmed ? "text-foreground/70" : "text-foreground",
						)}
					>
						{item.name}
					</p>
					{rare ? (
						<span className="rounded-full bg-card px-2 py-0.5 font-semibold text-[0.6875rem] text-foreground">
							Rare
						</span>
					) : null}
				</div>
				{description ? (
					<p className="mt-0.5 text-pretty text-muted-foreground text-sm leading-snug">
						{description}
					</p>
				) : null}
				<div className="mt-2.5 flex items-center gap-2.5">
					{item.globalPercent != null ? (
						<>
							<span
								className="h-1.5 w-20 overflow-hidden rounded-full bg-card"
								aria-hidden
							>
								<span
									className="block h-full rounded-full bg-foreground/60"
									style={{ width: `${Math.max(2, item.globalPercent)}%` }}
								/>
							</span>
							<span className="text-muted-foreground text-xs tabular-nums">
								{formatPercent(item.globalPercent)} of players
							</span>
						</>
					) : null}
					{unlockedOn ? (
						<span className="ml-auto text-foreground/80 text-xs">
							Unlocked {unlockedOn}
						</span>
					) : null}
				</div>
			</div>
		</li>
	);
}
