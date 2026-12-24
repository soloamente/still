import { cn } from "@still/ui/lib/utils";
import type { ReactNode } from "react";

export type StaffTableAlign = "left" | "right";

export interface StaffTableColumn {
	label: ReactNode;
	/** Numbers and the trailing status column sit right. */
	align?: StaffTableAlign;
}

/**
 * Staff reference table: no borders or rules, muted header labels, 48px rows,
 * the first column in full ink and the rest softer, and the hovered (or
 * selected) row lifted onto a faint rounded fill. One CSS grid template keeps
 * the header and every row aligned.
 */
export function StaffTable({
	template,
	columns,
	children,
	className,
}: {
	/** `grid-template-columns` shared by the header and every row. */
	template: string;
	columns: readonly StaffTableColumn[];
	children: ReactNode;
	className?: string;
}) {
	return (
		<div
			role="table"
			className={cn("w-full min-w-0", className)}
			style={{ ["--staff-cols" as string]: template }}
		>
			<div
				role="row"
				className="grid grid-cols-(--staff-cols) items-center gap-6 px-3.5 pb-3 text-muted-foreground text-sm"
			>
				{columns.map((column, index) => (
					<div
						// biome-ignore lint/suspicious/noArrayIndexKey: fixed column order.
						key={index}
						role="columnheader"
						className={cn(
							"min-w-0 truncate",
							column.align === "right" && "text-right",
						)}
					>
						{column.label}
					</div>
				))}
			</div>
			<div role="rowgroup">{children}</div>
		</div>
	);
}

export function StaffTableRow({
	cells,
	columns,
	isSelected = false,
	onSelect,
	children,
}: {
	cells: readonly ReactNode[];
	columns: readonly StaffTableColumn[];
	isSelected?: boolean;
	/** Makes the row a button that toggles `children` below it. */
	onSelect?: () => void;
	children?: ReactNode;
}) {
	const rowClass = cn(
		"grid min-h-12 w-full grid-cols-(--staff-cols) items-center gap-6 rounded-lg px-3.5 text-left text-sm transition-colors duration-150",
		isSelected
			? "bg-foreground/[0.05]"
			: "[@media(hover:hover)]:hover:bg-foreground/[0.05]",
	);
	const content = cells.map((cell, index) => (
		<div
			// biome-ignore lint/suspicious/noArrayIndexKey: fixed column order.
			key={index}
			role="cell"
			className={cn(
				"min-w-0 truncate tabular-nums",
				index === 0 ? "font-medium text-foreground" : "text-foreground/70",
				columns[index]?.align === "right" && "text-right",
			)}
		>
			{cell}
		</div>
	));
	return (
		<div role="row">
			{onSelect ? (
				<button
					type="button"
					className={cn(
						rowClass,
						"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
					)}
					aria-expanded={isSelected}
					onClick={onSelect}
				>
					{content}
				</button>
			) : (
				<div className={rowClass}>{content}</div>
			)}
			{isSelected && children ? (
				<div className="px-1 pt-1 pb-4">{children}</div>
			) : null}
		</div>
	);
}

/** Calm empty / loading line in the table's place. */
export function StaffTableNote({ children }: { children: ReactNode }) {
	return (
		<p className="px-3.5 py-6 text-center text-muted-foreground text-sm">
			{children}
		</p>
	);
}
