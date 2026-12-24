"use client";

import { cn } from "@still/ui/lib/utils";

import { LANDING_FOCUS_CLASS } from "@/app/_marketing/landing-section";

/**
 * Equal-width choices with a sliding pill. Equal widths mean the pill only ever
 * moves, never resizes, so it runs without layout work.
 */
export function RoadmapTabs<Id extends string>({
	label,
	value,
	options,
	onChange,
	className,
}: {
	label: string;
	value: Id;
	options: readonly { id: Id; label: string }[];
	onChange: (id: Id) => void;
	className?: string;
}) {
	const active = Math.max(
		0,
		options.findIndex((option) => option.id === value),
	);
	return (
		<fieldset
			aria-label={label}
			className={cn("relative flex rounded-full bg-card p-1", className)}
		>
			<span
				aria-hidden
				className="absolute inset-y-1 left-1 rounded-full bg-foreground/15 transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
				style={{
					width: `calc((100% - 0.5rem) / ${options.length})`,
					transform: `translateX(${active * 100}%)`,
				}}
			/>
			{options.map((option) => (
				<button
					key={option.id}
					type="button"
					aria-pressed={option.id === value}
					onClick={() => onChange(option.id)}
					className={cn(
						"relative h-10 min-w-0 flex-1 cursor-pointer select-none whitespace-nowrap rounded-full px-1 text-center font-medium text-sm transition-colors duration-150 sm:text-base",
						option.id === value
							? "text-foreground"
							: "text-foreground/65 [@media(hover:hover)]:hover:text-foreground",
						LANDING_FOCUS_CLASS,
					)}
				>
					{option.label}
				</button>
			))}
		</fieldset>
	);
}
