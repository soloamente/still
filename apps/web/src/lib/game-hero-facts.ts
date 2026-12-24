import type { ListingDetailScore } from "@/components/detail/listing-detail-score-row";
import type { GameDetailExtras } from "@/lib/game-extras-client";

/** IGDB game mode names, shortened for the hero line (IGDB spells them out in full). */
const HERO_GAME_MODE_LABELS: Record<string, string> = {
	"Single player": "Single-player",
	Multiplayer: "Multiplayer",
	"Co-operative": "Co-op",
	"Split screen": "Split-screen",
	"Massively Multiplayer Online (MMO)": "MMO",
	"Battle Royale": "Battle royale",
};
const HERO_GAME_MODE_MAX = 3;

export function heroGameModeLabels(modes: readonly string[]): string[] {
	const labels = modes.map((mode) => HERO_GAME_MODE_LABELS[mode] ?? mode);
	return [...new Set(labels)].slice(0, HERO_GAME_MODE_MAX);
}

/** Outside scores for the hero row, in the order the references show them. */
export function gameHeroScores(
	extras: GameDetailExtras | null,
): ListingDetailScore[] {
	const critics = extras?.critics;
	if (!critics) return [];
	const scores: ListingDetailScore[] = [];
	if (critics.metacritic)
		scores.push({
			label: "Metacritic",
			value: String(Math.round(critics.metacritic.score)),
			scale: "/100",
		});
	if (critics.critics)
		scores.push({
			label: "Critics",
			value: `${Math.round(critics.critics.score)}%`,
		});
	if (critics.players)
		scores.push({
			label: "Players",
			value: `${Math.round(critics.players.score)}%`,
		});
	if (critics.steam)
		scores.push({
			label: "Steam",
			value: `${Math.round(critics.steam.positivePercent)}%`,
		});
	return scores;
}
