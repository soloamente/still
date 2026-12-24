import { GameFactBadge } from "@/components/games/game-fact-badge";
import { GameFactIcon } from "@/components/games/game-fact-icon";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import type { GameDetailExtras } from "@/lib/game-extras-client";
import { openGameFacetSearch } from "@/lib/open-game-search";
import type { GameFacetKind } from "@/lib/search-query-tags";

function SearchBadges({
	facet,
	names,
}: {
	facet: GameFacetKind;
	names: readonly string[];
}) {
	return names.map((name) => (
		<li key={`${facet}:${name}`}>
			<GameFactBadge
				label={name}
				icon={
					<GameFactIcon
						facet={facet}
						name={name}
						className="size-4 shrink-0 text-muted-foreground"
					/>
				}
				onSearch={() => openGameFacetSearch(facet, name)}
				className="bg-background"
			/>
		</li>
	));
}

function multiplayerLines(
	mp: NonNullable<GameDetailExtras["multiplayer"]>,
): string[] {
	const lines: string[] = [];
	if (mp.onlineCoop || mp.onlineMax) {
		const label = mp.onlineCoop ? "Online co-op" : "Online";
		lines.push(
			mp.onlineMax ? `${label} · up to ${mp.onlineMax} players` : label,
		);
	}
	if (mp.localCoop || mp.localMax) {
		const label = mp.localCoop ? "Couch co-op" : "Local multiplayer";
		lines.push(mp.localMax ? `${label} · up to ${mp.localMax} players` : label);
	}
	if (mp.splitscreen) lines.push("Split screen");
	if (mp.lanCoop) lines.push("LAN co-op");
	if (mp.campaignCoop) lines.push("Co-op campaign");
	if (mp.dropIn) lines.push("Drop-in, drop-out");
	return lines;
}

export function GameModesSection({ extras }: { extras: GameDetailExtras }) {
	const listed = new Set(extras.modes.map((mode) => mode.toLowerCase()));
	const details = (
		extras.multiplayer ? multiplayerLines(extras.multiplayer) : []
	).filter((line) => !listed.has(line.toLowerCase()));
	if (!extras.modes.length && !details.length && !extras.perspectives.length) {
		return null;
	}
	const singleOnly =
		extras.modes.length === 1 && /single/i.test(extras.modes[0] ?? "");
	return (
		<MovieDetailBodySection
			title="How you play"
			subtitle={
				singleOnly ? "Single player only. There is no multiplayer." : undefined
			}
		>
			<div className="mx-auto flex max-w-3xl flex-col items-center gap-4">
				<ul className="flex flex-wrap items-center justify-center gap-2">
					<SearchBadges facet="mode" names={extras.modes} />
					<SearchBadges facet="perspective" names={extras.perspectives} />
				</ul>
				{details.length ? (
					<ul className="flex flex-wrap items-center justify-center gap-2">
						{details.map((line) => (
							<li
								key={line}
								className="rounded-full bg-background/60 px-4 py-1.5 text-foreground/85 text-sm"
							>
								{line}
							</li>
						))}
					</ul>
				) : null}
			</div>
		</MovieDetailBodySection>
	);
}
