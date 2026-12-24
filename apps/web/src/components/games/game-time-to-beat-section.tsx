import { cn } from "@still/ui/lib/utils";

import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import {
	formatGameHours,
	type TimeToBeat,
	timeToBeatRows,
} from "@/lib/game-time-to-beat";

/** Typical playtimes as bars; hours the viewer logged join them for comparison. */
export function GameTimeToBeatSection({
	times,
	viewerHours,
}: {
	times: TimeToBeat | undefined;
	viewerHours: string | null | undefined;
}) {
	const rows = timeToBeatRows(times, viewerHours);
	if (rows.length === 0) return null;
	return (
		<MovieDetailBodySection title="Time to beat">
			<ul className="mx-auto flex w-full max-w-2xl flex-col gap-5">
				{rows.map((row) => (
					<li key={row.id} className="flex flex-col gap-2">
						<div className="flex items-baseline justify-between gap-4">
							<span
								className={cn(
									"text-sm",
									row.id === "viewer"
										? "font-semibold text-foreground"
										: "text-muted-foreground",
								)}
							>
								{row.label}
							</span>
							<span className="font-semibold text-foreground text-lg tabular-nums">
								{formatGameHours(row.hours)}
							</span>
						</div>
						<span
							aria-hidden
							className="block h-2.5 overflow-hidden rounded-full bg-background"
						>
							<span
								className={cn(
									"block h-full rounded-full",
									row.id === "viewer" ? "bg-foreground" : "bg-foreground/35",
								)}
								style={{ width: `${row.percent}%` }}
							/>
						</span>
					</li>
				))}
			</ul>
		</MovieDetailBodySection>
	);
}
