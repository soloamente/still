import { cn } from "@still/ui/lib/utils";

export type ListingDetailScore = {
	/** Source name, e.g. TMDb or IGDB. */
	label: string;
	/** Display value, already formatted (e.g. "8.4" or "87%"). */
	value: string;
	/** Optional muted scale after the value, e.g. "/10". */
	scale?: string;
};

/**
 * Compact outside scores in the detail hero: a tiny source label over each
 * value, side by side. Renders nothing when there are no scores.
 */
export function ListingDetailScoreRow({
	scores,
	className,
}: {
	scores: ListingDetailScore[];
	className?: string;
}) {
	if (scores.length === 0) return null;
	return (
		<dl
			className={cn(
				"flex flex-wrap items-end justify-center gap-x-6 gap-y-2",
				className,
			)}
		>
			{scores.map((score) => (
				<div key={score.label} className="flex flex-col items-start text-left">
					<dt className="text-[11px] text-foreground/60 leading-tight">
						{score.label}
					</dt>
					<dd className="font-medium text-foreground text-sm tabular-nums leading-tight">
						{score.value}
						{score.scale ? (
							<span className="text-foreground/50">{score.scale}</span>
						) : null}
					</dd>
				</div>
			))}
		</dl>
	);
}

/** TMDb vote average as a hero score, or none when TMDb has no votes. */
export function tmdbHeroScore(
	voteAverage: number | null | undefined,
): ListingDetailScore[] {
	if (voteAverage == null || !Number.isFinite(voteAverage) || voteAverage <= 0)
		return [];
	return [{ label: "TMDb", value: voteAverage.toFixed(1), scale: "/10" }];
}
