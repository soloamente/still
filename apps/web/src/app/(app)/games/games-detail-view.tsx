"use client";

import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import { useState } from "react";

import { GameDetailCommunityReviews } from "@/components/games/game-detail-community-reviews";
import { GameDetailPrimaryActions } from "@/components/games/game-detail-primary-actions";
import { GameDetailPublicLists } from "@/components/games/game-detail-public-lists";
import type { GameViewerLog } from "@/components/games/game-quick-log-sheet";
import { MissingArtworkPlaceholder } from "@/components/media/missing-artwork-placeholder";
import type { MovieListForPageTab } from "@/components/movie/movie-detail-list-tile";
import { DetailViewSegmentToolbar } from "@/components/ui/detail-view-segment-toolbar";
import { labelForGamePlatformGroup } from "@/lib/game-platform-labels";
import { isDirectGameTrailerUrl } from "@/lib/game-trailer-url";
import { formatLogRatingDisplay } from "@/lib/log-rating";

export type GameDetailPayload = {
	igdbId: number;
	title: string;
	year: number | null;
	coverUrl: string | null;
	about: {
		summary: string | null;
		developer: string | null;
		publisher: string | null;
		releaseDate: string | null;
		platforms: string[];
		timeToBeat?: {
			mainStory?: number;
			mainAndExtras?: number;
			completionist?: number;
		};
		screenshots?: string[];
		trailerUrl?: string | null;
	};
	whereToPlay: {
		storeNames: string[];
		priceText: string | null;
		discountPercent: number | null;
		needsWatchRegion: boolean;
	};
	community: {
		averageRating: number | null;
		ratingsCount: number;
	};
	details: {
		requirements: { minimum?: string; recommended?: string } | null;
		dlc: string[];
		achievements: {
			name: string;
			description: string;
			icon: string;
		}[];
	};
	attribution: string;
	viewerLog?: GameViewerLog | null;
};

type GameDetailTab = "about" | "where" | "community" | "details";

const TABS: { id: GameDetailTab; label: string }[] = [
	{ id: "about", label: "About" },
	{ id: "where", label: "Where to play" },
	{ id: "community", label: "Community" },
	{ id: "details", label: "Details" },
];

export function GamesDetailView({
	game,
	publicLists = [],
}: {
	game: GameDetailPayload;
	publicLists?: MovieListForPageTab[];
}) {
	const [tab, setTab] = useState<GameDetailTab>("about");

	return (
		<div className="flex flex-col gap-6 bg-card px-4 py-6 sm:px-8 sm:py-8">
			<div className="flex flex-col gap-6 sm:flex-row sm:items-end">
				<div className="relative mx-auto aspect-2/3 w-full max-w-[12rem] overflow-hidden rounded-2xl bg-background sm:mx-0">
					{game.coverUrl ? (
						<Image
							src={game.coverUrl}
							alt=""
							fill
							className="object-cover"
							sizes="12rem"
							priority
							unoptimized
						/>
					) : (
						<MissingArtworkPlaceholder
							label={game.title}
							className="size-full"
						/>
					)}
				</div>
				<div className="flex flex-1 flex-col gap-2 text-center sm:text-left">
					<h1 className="font-sans font-semibold text-2xl text-foreground tracking-tight sm:text-3xl">
						{game.title}
					</h1>
					{game.year != null ? (
						<p className="text-muted-foreground text-sm">{game.year}</p>
					) : null}
					<div className="mt-3">
						<GameDetailPrimaryActions
							gameId={game.igdbId}
							title={game.title}
							coverUrl={game.coverUrl}
							platforms={game.about.platforms}
							averageRating={game.community.averageRating}
							viewerLog={game.viewerLog ?? null}
						/>
					</div>
				</div>
			</div>

			<DetailViewSegmentToolbar
				aria-label="Game sections"
				value={tab}
				tabs={TABS}
				surface="card"
				renderTab={({ id, label, active, className, ...props }) => (
					<button
						type="button"
						key={id}
						className={className}
						{...props}
						onClick={() => setTab(id as GameDetailTab)}
						aria-current={active ? "page" : undefined}
					>
						{label}
					</button>
				)}
			/>

			<div className="min-h-[12rem] text-foreground text-sm leading-relaxed">
				{tab === "about" ? (
					<div className="flex flex-col gap-4">
						{game.about.summary ? (
							<p className="text-pretty">{game.about.summary}</p>
						) : null}
						{game.about.developer ? (
							<p>
								<span className="text-muted-foreground">Developer · </span>
								{game.about.developer}
							</p>
						) : null}
						{game.about.publisher ? (
							<p>
								<span className="text-muted-foreground">Publisher · </span>
								{game.about.publisher}
							</p>
						) : null}
						{game.about.releaseDate ? (
							<p>
								<span className="text-muted-foreground">Release · </span>
								{new Date(game.about.releaseDate).toLocaleDateString(
									undefined,
									{
										year: "numeric",
										month: "long",
										day: "numeric",
									},
								)}
							</p>
						) : null}
						{game.about.platforms.length > 0 ? (
							<p>
								<span className="text-muted-foreground">Platforms · </span>
								{game.about.platforms
									.map((platform) => labelForGamePlatformGroup(platform))
									.join(" · ")}
							</p>
						) : null}
						{game.about.timeToBeat?.mainStory != null ? (
							<p>
								<span className="text-muted-foreground">Main story · </span>
								{game.about.timeToBeat.mainStory} h
							</p>
						) : null}
						{game.about.timeToBeat?.mainAndExtras != null ? (
							<p>
								<span className="text-muted-foreground">
									Main and extras ·{" "}
								</span>
								{game.about.timeToBeat.mainAndExtras} h
							</p>
						) : null}
						{game.about.timeToBeat?.completionist != null ? (
							<p>
								<span className="text-muted-foreground">Completionist · </span>
								{game.about.timeToBeat.completionist} h
							</p>
						) : null}
						{game.about.screenshots && game.about.screenshots.length > 0 ? (
							<div className="flex gap-2 overflow-x-auto pb-2">
								{game.about.screenshots.map((url) => (
									<div
										key={url}
										className="relative h-28 w-48 shrink-0 overflow-hidden rounded-xl bg-background"
									>
										<Image
											src={url}
											alt=""
											fill
											className="object-cover"
											sizes="12rem"
											unoptimized
										/>
									</div>
								))}
							</div>
						) : null}
						{isDirectGameTrailerUrl(game.about.trailerUrl) ? (
							<div className="overflow-hidden rounded-2xl bg-background">
								<video
									className="aspect-video w-full object-cover"
									controls
									playsInline
									preload="metadata"
									src={game.about.trailerUrl ?? undefined}
								>
									<track kind="captions" />
								</video>
							</div>
						) : null}
					</div>
				) : null}

				{tab === "where" ? (
					<div className="flex flex-col gap-3">
						{game.whereToPlay.storeNames.length > 0 ? (
							<p>{game.whereToPlay.storeNames.join(" · ")}</p>
						) : null}
						{game.whereToPlay.needsWatchRegion ? (
							<p>Set your watch region to see the price.</p>
						) : null}
						{game.whereToPlay.priceText ? (
							<p>
								Steam · {game.whereToPlay.priceText}
								{game.whereToPlay.discountPercent != null &&
								game.whereToPlay.discountPercent > 0
									? ` (${game.whereToPlay.discountPercent}% off)`
									: ""}
							</p>
						) : null}
					</div>
				) : null}

				{tab === "community" ? (
					<div className="flex flex-col gap-6">
						<div className="flex flex-col gap-2">
							{game.community.ratingsCount > 0 &&
							game.community.averageRating != null ? (
								<p>
									Community score{" "}
									<span className="font-semibold">
										{formatLogRatingDisplay(game.community.averageRating)}
									</span>{" "}
									from {game.community.ratingsCount} public rating
									{game.community.ratingsCount === 1 ? "" : "s"}
								</p>
							) : (
								<p className="text-muted-foreground">No public ratings yet.</p>
							)}
						</div>
						<GameDetailCommunityReviews
							gameId={game.igdbId}
							gameTitle={game.title}
							coverUrl={game.coverUrl}
							averageRating={game.community.averageRating}
						/>
						<GameDetailPublicLists lists={publicLists} />
					</div>
				) : null}

				{tab === "details" ? (
					<div className="flex flex-col gap-4">
						{game.details.requirements?.minimum ? (
							<div>
								<p className="mb-1 font-medium">Minimum</p>
								<p className="whitespace-pre-wrap text-muted-foreground">
									{game.details.requirements.minimum}
								</p>
							</div>
						) : null}
						{game.details.requirements?.recommended ? (
							<div>
								<p className="mb-1 font-medium">Recommended</p>
								<p className="whitespace-pre-wrap text-muted-foreground">
									{game.details.requirements.recommended}
								</p>
							</div>
						) : null}
						{game.details.dlc.length > 0 ? (
							<div>
								<p className="mb-1 font-medium">DLC</p>
								<ul className="list-inside list-disc text-muted-foreground">
									{game.details.dlc.map((name) => (
										<li key={name}>{name}</li>
									))}
								</ul>
							</div>
						) : null}
						{game.details.achievements.length > 0 ? (
							<ul className="flex flex-col gap-3">
								{game.details.achievements.map((entry) => (
									<li
										key={entry.name}
										className={cn(
											"flex items-start gap-3 rounded-2xl bg-background p-3",
										)}
									>
										{entry.icon ? (
											// Steam achievement icons are third-party artwork.
											// eslint-disable-next-line @next/next/no-img-element
											<img
												src={entry.icon}
												alt=""
												className="size-10 rounded-lg bg-card object-cover"
											/>
										) : null}
										<div>
											<p className="font-medium">{entry.name}</p>
											{entry.description ? (
												<p className="text-muted-foreground text-xs">
													{entry.description}
												</p>
											) : null}
										</div>
									</li>
								))}
							</ul>
						) : null}
					</div>
				) : null}
			</div>

			<p className="text-center text-muted-foreground text-xs">
				{game.attribution}
			</p>
		</div>
	);
}
