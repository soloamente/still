"use client";

import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@still/ui/components/popover";
import { ChevronDownGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronDownGlyph18";
import { cn } from "@still/ui/lib/utils";
import {
	type KeyboardEvent,
	type ReactNode,
	useMemo,
	useRef,
	useState,
} from "react";

import "@/components/ui/select-morph.css";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { useOverlayRoot } from "@/lib/overlay-root";

export type StillPopoverSelectOption = {
	value: string;
	label: string;
	icon?: ReactNode;
};

/** Where a key moves the focus in the list, or -1. A letter finds the next match. */
function nextOptionIndex(
	key: string,
	index: number,
	options: readonly StillPopoverSelectOption[],
): number {
	const count = options.length;
	if (key === "ArrowDown") return Math.min(count - 1, index + 1);
	if (key === "ArrowUp") return Math.max(0, index - 1);
	if (key === "Home") return 0;
	if (key === "End") return count - 1;
	if (key.length !== 1 || key === " ") return -1;
	const letter = key.toLowerCase();
	const order = options.map((_, i) => (index + 1 + i) % count);
	return (
		order.find((i) => options[i]?.label.toLowerCase().startsWith(letter)) ?? -1
	);
}

/**
 * Field select for sheets and toolbars. The field itself grows into the list
 * (`select-morph.css`); it never opens a second surface over itself.
 */
export function StillPopoverSelect({
	id,
	value,
	onChange,
	options,
	placeholder,
	disabled = false,
	listAriaLabel,
	popoverPositionerClassName,
	popoverSide = "top",
	wrapperClassName,
	triggerClassName,
	contentClassName,
	popoverAlign = "start",
	surface = "background",
}: {
	id: string;
	value: string;
	onChange: (next: string) => void;
	options: StillPopoverSelectOption[];
	placeholder: string;
	disabled?: boolean;
	listAriaLabel: string;
	/** Raise above portaled modals (`APP_MODAL_POPOVER_POSITIONER_CLASS`). */
	popoverPositionerClassName?: string;
	popoverSide?: "top" | "bottom" | "left" | "right";
	/** Override the full-width field wrapper (e.g. a compact pill in a row). */
	wrapperClassName?: string;
	triggerClassName?: string;
	contentClassName?: string;
	/** `end` for triggers at the right edge of a dialog. */
	popoverAlign?: "start" | "center" | "end";
	/** The trigger's own colour, so the list opens in it. */
	surface?: "background" | "card";
}) {
	const [open, setOpen] = useState(false);
	const listRef = useRef<HTMLDivElement>(null);

	const selected = useMemo(
		() => options.find((option) => option.value === value),
		[options, value],
	);

	const triggerClass = cn(
		"flex h-11 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-2xl border-0 border-transparent bg-background px-3.5 text-left text-base text-foreground shadow-none outline-none ring-0 transition-colors duration-200 ease-out motion-reduce:transition-none",
		DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
		"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/45",
		disabled && "pointer-events-none opacity-50",
		triggerClassName,
	);

	// Inside Settings the list has to open in that dialog, not under it.
	const overlayRoot = useOverlayRoot();

	const fieldContent = (chevronClassName?: string) => (
		<>
			{selected?.icon}
			<span
				className={cn(
					"min-w-0 flex-1 truncate",
					!selected && "text-muted-foreground",
				)}
			>
				{selected?.label ?? placeholder}
			</span>
			<ChevronDownGlyph18
				className={cn(
					"size-4 shrink-0 text-muted-foreground",
					chevronClassName,
				)}
				aria-hidden
			/>
		</>
	);

	const optionElements = () =>
		Array.from(
			listRef.current?.querySelectorAll<HTMLElement>("[role=option]") ?? [],
		);
	/** Opens on the chosen row, scrolled to by hand so the page never moves. */
	const focusChosen = () => {
		const list = listRef.current;
		const rows = optionElements();
		const row = rows.find((el) => el.ariaSelected === "true") ?? rows[0];
		if (list && row) {
			list.scrollTop =
				row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
		}
		return row ?? true;
	};
	const onListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		const rows = optionElements();
		const next = nextOptionIndex(
			event.key,
			rows.indexOf(event.target as HTMLElement),
			options,
		);
		if (next < 0) return;
		event.preventDefault();
		rows[next]?.focus();
	};

	return (
		// Lock row height so the open list never reflows siblings.
		<div className={cn("relative min-h-11 w-full", wrapperClassName)}>
			<Popover open={open} onOpenChange={setOpen} modal={false}>
				<PopoverTrigger
					id={id}
					type="button"
					disabled={disabled}
					className={triggerClass}
					aria-haspopup="listbox"
					aria-expanded={open}
				>
					{fieldContent()}
				</PopoverTrigger>
				<PopoverContent
					side={popoverSide}
					align={popoverAlign}
					sideOffset={({ anchor }) => -anchor.height}
					positionMethod="fixed"
					portalContainer={overlayRoot}
					positionerClassName={popoverPositionerClassName}
					initialFocus={focusChosen}
					data-surface={surface}
					className={cn(
						"still-popover-select select-morph flex w-max min-w-(--anchor-width) max-w-[min(22rem,var(--available-width))] flex-col overflow-hidden border-0 p-0 shadow-none",
						contentClassName,
					)}
				>
					{/* The field, still in place. A press on it folds the list away. */}
					<button
						type="button"
						tabIndex={-1}
						aria-hidden
						onClick={() => setOpen(false)}
						className={cn(
							triggerClass,
							"select-morph-field h-(--anchor-height) w-(--anchor-width) bg-transparent [@media(hover:hover)]:hover:bg-transparent",
						)}
					>
						{fieldContent("select-morph-chevron")}
					</button>
					<div
						ref={listRef}
						className="still-popover-select-list relative"
						role="listbox"
						tabIndex={-1}
						aria-label={listAriaLabel}
						data-lenis-prevent
						onKeyDown={onListKeyDown}
					>
						{options.map((option) => {
							const active = option.value === value;
							return (
								<button
									key={option.value}
									type="button"
									role="option"
									tabIndex={-1}
									aria-selected={active}
									className={cn(
										"flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-[calc(var(--select-field-radius)-0.5rem)] px-3 py-2 text-left font-medium text-foreground text-sm outline-none transition-colors duration-150 ease-out focus-visible:bg-foreground/15 motion-reduce:transition-none [@media(hover:hover)]:hover:bg-foreground/10",
										active && "bg-foreground/10",
									)}
									onClick={() => {
										onChange(option.value);
										setOpen(false);
									}}
								>
									{option.icon}
									<span className="min-w-0 truncate">{option.label}</span>
								</button>
							);
						})}
					</div>
				</PopoverContent>
			</Popover>
		</div>
	);
}
