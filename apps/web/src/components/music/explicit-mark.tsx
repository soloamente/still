import { cn } from "@still/ui/lib/utils";

/** The small E beside an explicit song. */
export function ExplicitMark({ className }: { className?: string }) {
	return (
		<span
			className={cn(
				"inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] bg-current/15 font-semibold text-[10px] leading-none",
				className,
			)}
		>
			<span aria-hidden>E</span>
			<span className="sr-only">Explicit</span>
		</span>
	);
}
