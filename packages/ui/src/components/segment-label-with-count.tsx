/** Two-line `SegmentedPillToolbar` option label: name + quiet count. */
export function SegmentLabelWithCount({
	label,
	count,
}: {
	label: string;
	count: string;
}) {
	return (
		<span className="flex flex-col items-center leading-tight">
			<span>{label}</span>
			<span className="font-mono text-[10px] text-muted-foreground uppercase tracking-[0.08em]">
				{count}
			</span>
		</span>
	);
}
