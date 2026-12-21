import {
	type CloseUpEntry,
	type CloseUpMedium,
	clueLines,
	MAX_TRIES,
} from "@/lib/close-up";

export function CloseUpGuesses({
	entries,
	medium,
}: {
	entries: readonly CloseUpEntry[];
	medium: CloseUpMedium;
}) {
	if (entries.length === 0) return null;
	return (
		<ol className="flex flex-col gap-2" aria-label="Your tries, latest first">
			{entries
				.map((entry, index) => (
					<li
						// biome-ignore lint/suspicious/noArrayIndexKey: skips have no id, and tries are only added at the end.
						key={`${index}-${entry.kind === "guess" ? entry.titleId : "skip"}`}
						className="rounded-2xl bg-background px-4 py-3"
					>
						<div className="flex items-baseline justify-between gap-3">
							<p className="font-medium text-sm">
								{entry.kind === "skip" ? "Skipped" : entry.title}
								{entry.kind === "guess" && entry.correct ? " (correct)" : null}
							</p>
							<p className="shrink-0 text-muted-foreground text-xs tabular-nums">
								{index + 1} of {MAX_TRIES}
							</p>
						</div>
						{entry.kind === "guess" && entry.clues ? (
							<dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
								{clueLines(entry.clues, medium).map((line) => (
									<div key={line.label} className="min-w-0">
										<dt className="text-muted-foreground text-xs">
											{line.label}
										</dt>
										<dd className="text-pretty">{line.text}</dd>
									</div>
								))}
							</dl>
						) : null}
					</li>
				))
				.reverse()}
		</ol>
	);
}
