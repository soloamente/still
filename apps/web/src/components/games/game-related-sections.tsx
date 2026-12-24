"use client";

import {
	GamePosterCard,
	GamePosterRail,
} from "@/components/games/game-poster-rail";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { GAME_DETAIL_SECTION } from "@/lib/game-detail-sections";
import type {
	GameDetailExtras,
	GameRelatedGame,
} from "@/lib/game-extras-client";

function posterRailKey(games: readonly GameRelatedGame[]): string {
	return games.map((game) => game.igdbId).join(",");
}

/**
 * Numbered main entries ("The Witcher", "The Witcher 2: …", "The Witcher IV")
 * as opposed to spin-offs that put a subtitle straight after the series name.
 */
function isMainlineSeriesTitle(title: string, seriesName: string): boolean {
	const normalize = (value: string) =>
		value
			.toLowerCase()
			.replace(/^the\s+/, "")
			.trim();
	const name = normalize(seriesName);
	const rest = normalize(title);
	if (!rest.startsWith(name)) return false;
	const tail = rest.slice(name.length).trim();
	if (!tail) return true;
	return /^(\d+|[ivx]+)\b/.test(tail);
}

export function GameSeriesSection({ extras }: { extras: GameDetailExtras }) {
	const series = extras.series;
	if (!series) return null;
	const currentIndex = series.games.findIndex((game) => game.isCurrent);
	// Previous / next only between main entries, not spin-offs released in between.
	const mainline = series.games
		.map((game, index) => ({ game, index }))
		.filter(({ game }) => isMainlineSeriesTitle(game.title, series.name));
	const mainPosition = mainline.findIndex(
		({ index }) => index === currentIndex,
	);
	const previousIndex =
		mainPosition > 0 ? mainline[mainPosition - 1]?.index : undefined;
	const nextIndex =
		mainPosition >= 0 ? mainline[mainPosition + 1]?.index : undefined;
	const badgeFor = (index: number): string | null => {
		if (index === currentIndex) return "This game";
		if (index === previousIndex) return "Previous game";
		if (index === nextIndex) return "Next game";
		return null;
	};
	return (
		<MovieDetailBodySection
			id={GAME_DETAIL_SECTION.series}
			title={`The ${series.name.replace(/^the\s+/i, "")} series`}
			subtitle={`${series.games.length} games, oldest first`}
		>
			<div className="mx-auto w-full max-w-5xl">
				<GamePosterRail
					scrollToCurrent
					contentKey={posterRailKey(series.games)}
				>
					{series.games.map((game, index) => (
						<GamePosterCard
							key={game.igdbId}
							game={game}
							badge={badgeFor(index)}
							current={game.isCurrent}
						/>
					))}
				</GamePosterRail>
			</div>
		</MovieDetailBodySection>
	);
}

const RELATED_GROUPS: {
	key: keyof GameDetailExtras["related"];
	title: string;
}[] = [
	{ key: "expansions", title: "Expansions" },
	{ key: "standalone", title: "Standalone expansions" },
	{ key: "dlcs", title: "DLC" },
	{ key: "remakes", title: "Remakes" },
	{ key: "remasters", title: "Remasters" },
];

/** Expansions, DLC, remakes and remasters; Steam DLC names when IGDB has none. */
export function GameRelatedSection({
	extras,
	steamDlcNames,
}: {
	extras: GameDetailExtras | null;
	steamDlcNames: readonly string[];
}) {
	const groups = extras
		? RELATED_GROUPS.map((group) => ({
				...group,
				games: extras.related[group.key],
			})).filter((group) => group.games.length > 0)
		: [];
	const total = groups.reduce((sum, group) => sum + group.games.length, 0);
	if (!groups.length && !steamDlcNames.length) return null;
	const subtitle = groups.length
		? `${total} related ${total === 1 ? "release" : "releases"}`
		: `${steamDlcNames.length} DLC on Steam`;
	return (
		<MovieDetailBodySection title="Expansions & more" subtitle={subtitle}>
			<div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
				{groups.length ? (
					groups.map((group) => (
						<div key={group.key} className="flex flex-col gap-3">
							<h3 className="px-1 text-center font-semibold text-foreground text-sm">
								{group.title}
								<span className="ml-1.5 font-normal text-muted-foreground tabular-nums">
									{group.games.length}
								</span>
							</h3>
							<GamePosterRail contentKey={posterRailKey(group.games)}>
								{group.games.map((game) => (
									<GamePosterCard key={game.igdbId} game={game} />
								))}
							</GamePosterRail>
						</div>
					))
				) : (
					<ul className="flex flex-wrap justify-center gap-2">
						{steamDlcNames.map((name) => (
							<li
								key={name}
								className="rounded-full bg-background px-4 py-2 text-foreground text-sm"
							>
								{name}
							</li>
						))}
					</ul>
				)}
			</div>
		</MovieDetailBodySection>
	);
}

/** IGDB's similar games, minus anything the series and DLC rows already show. */
export function GameSimilarSection({ extras }: { extras: GameDetailExtras }) {
	const shown = new Set(
		[
			...(extras.series?.games ?? []),
			...Object.values(extras.related).flat(),
		].map((game) => game.igdbId),
	);
	const games = extras.similar.filter((game) => !shown.has(game.igdbId));
	if (!games.length) return null;
	return (
		<MovieDetailBodySection
			id={GAME_DETAIL_SECTION.similar}
			title="More like this"
		>
			<div className="mx-auto w-full max-w-5xl">
				<GamePosterRail contentKey={posterRailKey(games)}>
					{games.map((game) => (
						<GamePosterCard key={game.igdbId} game={game} />
					))}
				</GamePosterRail>
			</div>
		</MovieDetailBodySection>
	);
}
