"use client";

import { cn } from "@still/ui/lib/utils";
import type { ReactNode } from "react";

/** The tall empty band the word filters sit centred in (reference spacing). */
export const STAFF_FILTER_BAND_CLASSNAME =
	"flex min-h-[13rem] items-center justify-center sm:min-h-[19rem]";

export interface StaffTextFilterOption<T extends string> {
	id: T;
	label: string;
}

/**
 * Large word filter from the staff reference ("All Draft Open Late Paid"):
 * the active word in full ink, the rest muted, no chrome around them.
 */
export function StaffTextFilter<T extends string>({
	value,
	options,
	onChange,
	"aria-label": ariaLabel,
	className,
}: {
	value: T;
	options: readonly StaffTextFilterOption<T>[];
	onChange: (next: T) => void;
	"aria-label": string;
	className?: string;
}) {
	return (
		<div
			role="tablist"
			aria-label={ariaLabel}
			className={cn(
				"flex flex-wrap items-baseline justify-center gap-x-[0.6em] gap-y-1 text-2xl sm:text-[1.625rem]",
				className,
			)}
		>
			{options.map((option) => {
				const isActive = option.id === value;
				return (
					<button
						key={option.id}
						type="button"
						role="tab"
						aria-selected={isActive}
						onClick={() => onChange(option.id)}
						className={cn(
							"rounded-md tracking-[-0.01em] transition-colors duration-200",
							"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
							isActive
								? "text-foreground"
								: "text-muted-foreground [@media(hover:hover)]:hover:text-foreground/80",
						)}
					>
						{option.label}
					</button>
				);
			})}
		</div>
	);
}

/** Row above a staff table: quiet controls on the left and right. */
export function StaffToolbarRow({
	start,
	end,
}: {
	start?: ReactNode;
	end?: ReactNode;
}) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-3.5 pb-6 text-sm">
			<div className="flex min-w-0 items-center gap-3">{start}</div>
			<div className="flex min-w-0 items-center gap-3">{end}</div>
		</div>
	);
}

/** Small word switch for the toolbar row (range, mode, status). */
export function StaffSmallFilter<T extends string>({
	value,
	options,
	onChange,
	"aria-label": ariaLabel,
}: {
	value: T;
	options: readonly StaffTextFilterOption<T>[];
	onChange: (next: T) => void;
	"aria-label": string;
}) {
	return (
		<div role="radiogroup" aria-label={ariaLabel} className="flex gap-3">
			{options.map((option) => (
				<button
					key={option.id}
					type="button"
					role="radio"
					aria-checked={option.id === value}
					onClick={() => onChange(option.id)}
					className={cn(
						"rounded-md tabular-nums transition-colors duration-200",
						option.id === value
							? "text-foreground"
							: "text-muted-foreground [@media(hover:hover)]:hover:text-foreground/80",
					)}
				>
					{option.label}
				</button>
			))}
		</div>
	);
}

/** Text-only action in the toolbar row ("New article"). */
export function StaffTextAction({
	onClick,
	children,
}: {
	onClick: () => void;
	children: ReactNode;
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			className="rounded-md text-foreground transition-colors duration-200 [@media(hover:hover)]:hover:text-foreground/70"
		>
			{children}
		</button>
	);
}

/** Expanded row / editor surface under a staff table row. */
export const STAFF_DETAIL_CARD_CLASSNAME =
	"flex flex-col gap-5 rounded-2xl bg-foreground/[0.03] p-4 sm:p-5";

/** Borderless field chrome for staff forms (inputs, textareas, selects). */
export const STAFF_FIELD_CLASSNAME =
	"rounded-xl border-transparent bg-foreground/[0.05] shadow-none focus-visible:border-transparent focus-visible:ring-1 focus-visible:ring-foreground/20";

/** Pill buttons in staff forms. */
export const STAFF_BUTTON_CLASSNAME = "rounded-full border-transparent";

/** Segmented toolbar inside a staff form, matching the header pill. */
export const STAFF_SEGMENTED_CLASSNAMES = {
	className: "w-fit self-start bg-foreground/[0.05]",
	indicatorClassName: "bg-foreground/[0.09]",
} as const;
