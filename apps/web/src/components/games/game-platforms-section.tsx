import { GamepadGlyph18 } from "@still/ui/icons/nucleo-ui/GamepadGlyph18";
import { cn } from "@still/ui/lib/utils";
import Image from "next/image";

import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { GAME_DETAIL_SECTION } from "@/lib/game-detail-sections";
import type { GameRelease } from "@/lib/game-extras-client";
import {
	type GamePlatformFamily,
	gamePlatformFamilies,
} from "@/lib/game-platform-families";
import { platformLogoDevMarks } from "@/lib/game-platform-logo-dev";
import { formatHeroDate } from "@/lib/listing-detail-hero-facts";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

function PlatformCard({ family }: { family: GamePlatformFamily }) {
	const logoUrl = platformLogoDevMarks([
		family.label,
		...family.versions.map((version) => version.name),
	])[0]?.logoUrl;
	return (
		<li className="flex w-full min-w-0 flex-col gap-3 rounded-3xl bg-background p-4 sm:w-72 sm:gap-4 sm:p-5">
			<div className="flex items-center gap-3">
				{logoUrl ? (
					<Image
						src={tmdbCorsSrc(logoUrl)}
						crossOrigin={tmdbCrossOrigin(logoUrl)}
						alt=""
						width={36}
						height={36}
						className="size-9 rounded-full object-cover"
						unoptimized
					/>
				) : (
					<span className="grid size-9 place-items-center rounded-full bg-card text-muted-foreground">
						<GamepadGlyph18 className="size-4.5" aria-hidden />
					</span>
				)}
				<h3 className="font-semibold text-base text-foreground">
					{family.label}
				</h3>
			</div>
			<ul className="flex flex-col gap-2 text-sm">
				{family.versions.map((version) => (
					<li
						key={version.name}
						className="flex items-baseline justify-between gap-4"
					>
						<span className="min-w-0 text-foreground">{version.name}</span>
						{version.date ? (
							<span className="shrink-0 text-muted-foreground tabular-nums">
								{formatHeroDate(version.date)}
							</span>
						) : null}
					</li>
				))}
			</ul>
		</li>
	);
}

/** Where to play: one card per maker, with the date it came out on each machine. */
export function GamePlatformsSection({
	platformNames,
	releases,
}: {
	platformNames: readonly string[];
	/** Empty until the extras load; dates then fill in without moving the row. */
	releases: readonly GameRelease[];
}) {
	const families = gamePlatformFamilies(platformNames, releases);
	if (families.length === 0) return null;
	return (
		<MovieDetailBodySection
			id={GAME_DETAIL_SECTION.platforms}
			title="Where to play"
		>
			<ul
				className={cn(
					"mx-auto flex max-w-5xl flex-wrap items-stretch justify-center gap-3 sm:gap-4",
				)}
			>
				{families.map((family) => (
					<PlatformCard key={family.id} family={family} />
				))}
			</ul>
		</MovieDetailBodySection>
	);
}
