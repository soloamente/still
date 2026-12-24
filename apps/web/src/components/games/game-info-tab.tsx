"use client";

import type { GameDetailPayload } from "@/app/(app)/games/games-detail-view";
import { GameAwardsSection } from "@/components/games/game-awards-section";
import { GameCastArc } from "@/components/games/game-cast-arc";
import { GameCriticsSection } from "@/components/games/game-critics-section";
import { GameFactsSection } from "@/components/games/game-facts-section";
import { GameFriendsSection } from "@/components/games/game-friends-section";
import { GameMediaFrame } from "@/components/games/game-media-frame";
import { GameModesSection } from "@/components/games/game-modes-section";
import { GamePlatformsSection } from "@/components/games/game-platforms-section";
import {
	GameRelatedSection,
	GameSeriesSection,
	GameSimilarSection,
} from "@/components/games/game-related-sections";
import { GameSystemRequirements } from "@/components/games/game-system-requirements";
import { GameTimeToBeatSection } from "@/components/games/game-time-to-beat-section";
import { MovieDetailStillsSection } from "@/components/movie/movie-detail-stills-carousel";
import { GAME_DETAIL_SECTION } from "@/lib/game-detail-sections";
import type {
	GameAwardEntry,
	GameDetailExtras,
} from "@/lib/game-extras-client";
import type {
	GameCredits,
	GameMedia,
	GameResource,
} from "@/lib/game-media-credits-client";
import { gamePlatformDisplayNames } from "@/lib/game-platform-labels";
import { igdbHeroArtUrl } from "@/lib/igdb-image-url";

const PC_PLATFORMS = ["Windows", "macOS", "Linux"];

/**
 * Screenshot slides for the stills carousel. Steam and IGDB can list the same
 * image twice, so dedupe by URL (the URL is also the React key).
 */
function uniqueScreenshotSlides(
	screens: readonly { fullUrl: string }[],
	title: string,
): { key: string; src: string; label: string }[] {
	const seen = new Set<string>();
	const slides: { key: string; src: string; label: string }[] = [];
	for (const screen of screens) {
		const src = igdbHeroArtUrl(screen.fullUrl);
		if (seen.has(src)) continue;
		seen.add(src);
		slides.push({
			key: src,
			src,
			label: `${title} screenshot ${slides.length + 1}`,
		});
	}
	return slides;
}

/** Holds a section's place while it loads, so the page doesn't jump. */
function SectionPlaceholder({ className }: { className: string }) {
	return (
		<div
			aria-hidden
			className={`mx-auto w-full rounded-[2rem] bg-background/60 ${className}`}
		/>
	);
}

/** Everything on Info under the hero. Late sections each load on their own. */
export function GameInfoTab({
	game,
	media,
	credits,
	extras,
	awards,
}: {
	game: GameDetailPayload;
	media: GameResource<GameMedia>;
	credits: GameResource<GameCredits>;
	extras: GameResource<GameDetailExtras>;
	awards: GameResource<{ awards: GameAwardEntry[] }>;
}) {
	const loaded = extras.status === "ready" ? extras.data : null;
	const igdbPlatforms = (game.about.platformLogos ?? []).map(
		(entry) => entry.name,
	);
	const platformLabels = gamePlatformDisplayNames(
		igdbPlatforms,
		game.about.platforms,
	);
	const screens = media.status === "ready" ? media.data.screens : [];
	return (
		<>
			{media.status === "loading" ? (
				<SectionPlaceholder className="h-64 max-w-6xl" />
			) : null}
			{media.status === "ready" ? (
				<GameMediaFrame media={media.data} title={game.title} />
			) : null}
			{screens.length > 0 ? (
				<MovieDetailStillsSection
					sectionId={GAME_DETAIL_SECTION.screenshots}
					heading="Screenshots"
					kindLabel="Screenshot"
					title={game.title}
					ariaLabel="Screenshots"
					controlsAriaLabel="Screenshot slides"
					screenshots={uniqueScreenshotSlides(screens, game.title)}
				/>
			) : null}
			{credits.status === "loading" ? (
				<SectionPlaceholder className="h-72 max-w-5xl" />
			) : null}
			{credits.status === "ready" ? (
				<GameCastArc credits={credits.data} title={game.title} />
			) : null}
			<GamePlatformsSection
				platformNames={igdbPlatforms.length ? igdbPlatforms : platformLabels}
				releases={loaded?.facts.releases ?? []}
			/>
			{loaded ? <GameModesSection extras={loaded} /> : null}
			<GameTimeToBeatSection
				times={game.about.timeToBeat}
				viewerHours={game.viewerLog?.gameHours}
			/>
			{extras.status === "loading" ? (
				<SectionPlaceholder className="h-72 max-w-3xl" />
			) : null}
			{loaded ? <GameCriticsSection extras={loaded} /> : null}
			{awards.status === "ready" ? (
				<GameAwardsSection awards={awards.data.awards} />
			) : null}
			<GameFriendsSection gameId={game.igdbId} />
			{loaded ? <GameSeriesSection extras={loaded} /> : null}
			<GameRelatedSection extras={loaded} steamDlcNames={game.details.dlc} />
			{loaded ? <GameSimilarSection extras={loaded} /> : null}
			<GameFactsSection about={game.about} facts={loaded?.facts ?? null} />
			<GameSystemRequirements
				requirements={game.details.requirements}
				requirementsByPlatform={game.details.requirementsByPlatform ?? null}
				pcPlatforms={platformLabels.filter((label) =>
					PC_PLATFORMS.includes(label),
				)}
			/>
		</>
	);
}
