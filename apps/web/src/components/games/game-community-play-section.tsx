import { cn } from "@still/ui/lib/utils";

import type { GameDetailPayload } from "@/app/(app)/games/games-detail-view";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { formatGameHours } from "@/lib/game-time-to-beat";

const STATUSES = [
	{ id: "finished", label: "Finished", fill: "bg-foreground" },
	{ id: "playing", label: "Playing", fill: "bg-foreground/50" },
	{ id: "dropped", label: "Dropped", fill: "bg-foreground/20" },
] as const;

/** How far people got, from public logs. Hidden until someone set a status. */
export function GameCommunityPlaySection({
	community,
}: {
	community: GameDetailPayload["community"];
}) {
	const { statusCounts, averageHours, playersCount = 0 } = community;
	if (!statusCounts) return null;
	const total =
		statusCounts.finished + statusCounts.playing + statusCounts.dropped;
	if (total === 0) return null;
	const subtitle = [
		`${playersCount.toLocaleString("en-US")} ${playersCount === 1 ? "person" : "people"} logged it`,
		averageHours != null ? `${formatGameHours(averageHours)} on average` : null,
	]
		.filter(Boolean)
		.join(" · ");
	return (
		<MovieDetailBodySection title="How far people got" subtitle={subtitle}>
			<div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
				<div
					aria-hidden
					className="flex h-3 gap-1 overflow-hidden rounded-full bg-background"
				>
					{STATUSES.map(({ id, fill }) =>
						statusCounts[id] > 0 ? (
							<span
								key={id}
								className={cn("h-full rounded-full", fill)}
								style={{ flexGrow: statusCounts[id] }}
							/>
						) : null,
					)}
				</div>
				<ul className="grid grid-cols-3 gap-3">
					{STATUSES.map(({ id, label, fill }) => (
						<li key={id} className="flex flex-col items-center gap-1">
							<span className="font-semibold text-2xl text-foreground tabular-nums">
								{statusCounts[id].toLocaleString("en-US")}
							</span>
							<span className="flex items-center gap-1.5 text-muted-foreground text-sm">
								<span aria-hidden className={cn("size-2 rounded-full", fill)} />
								{label}
							</span>
						</li>
					))}
				</ul>
			</div>
		</MovieDetailBodySection>
	);
}
