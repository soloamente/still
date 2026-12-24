/** Adapted from the counter in uibrik's free textarea (MIT, `uibrik-license.txt`). */

import { cn } from "@still/ui/lib/utils";

const RADIUS = 9;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const WARN_AT = 0.8;
/** The number only shows once it is worth reading. */
const COUNT_FROM = 40;

/** Fills as you write, turns amber near the limit, then counts down what's left. */
export function CharacterRing({
	id,
	length,
	limit,
	className,
}: {
	/** For the field's `aria-describedby`. */
	id?: string;
	length: number;
	limit: number;
	className?: string;
}) {
	const share = Math.min(1, length / limit);
	const left = Math.max(0, limit - length);
	const isFull = left === 0;
	const showsCount = left <= COUNT_FROM;

	return (
		<div
			className={cn(
				"flex h-6 items-center justify-end gap-2 text-muted-foreground text-xs",
				className,
			)}
		>
			<span id={id} className="sr-only">
				{length} of {limit} characters
			</span>
			{showsCount ? (
				<span
					aria-hidden
					className={cn(
						"font-medium tabular-nums",
						isFull && "text-destructive",
					)}
				>
					{left}
				</span>
			) : null}
			<svg
				aria-hidden="true"
				viewBox="0 0 24 24"
				fill="none"
				strokeWidth={2.5}
				className="size-5 -rotate-90"
			>
				<circle cx={12} cy={12} r={RADIUS} className="stroke-foreground/15" />
				<circle
					cx={12}
					cy={12}
					r={RADIUS}
					strokeLinecap="round"
					strokeDasharray={CIRCUMFERENCE}
					strokeDashoffset={CIRCUMFERENCE * (1 - share)}
					className={cn(
						"transition-[stroke-dashoffset,stroke] duration-200 ease-out motion-reduce:transition-none",
						length === 0
							? "stroke-transparent"
							: isFull
								? "stroke-destructive"
								: share >= WARN_AT
									? "stroke-desert-orange"
									: "stroke-foreground",
					)}
				/>
			</svg>
		</div>
	);
}
