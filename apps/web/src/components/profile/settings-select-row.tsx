"use client";

import { ChevronDownGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronDownGlyph18";
import { CircleCheckGlyph18 } from "@still/ui/icons/nucleo-ui/CircleCheckGlyph18";
import { cn } from "@still/ui/lib/utils";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import {
	Select,
	SelectContent,
	SelectEmpty,
	SelectInput,
	SelectItem,
	SelectItemIcon,
	SelectItemIndicator,
	SelectList,
	SelectTrigger,
	SelectValue,
	SelectValueIcon,
} from "@ui-sdk/react/select";
import { type ReactNode, useState } from "react";
import "@/components/ui/select-morph.css";

/** Stands in for `""` ("same as…" options), which the select reads as nothing picked. */
const EMPTY_VALUE = "default";
/** Longer lists get a search field. */
const SEARCH_FROM = 12;
/** The list opens over its field, which is `h-11`. */
const FIELD_HEIGHT = 44;

export type SettingsSelectOption = {
	value: string;
	label: string;
	icon?: ReactNode;
};

/** Setting picked from a longer list: the field grows into it on desktop, a bottom sheet on phones. */
export function SettingsSelectRow({
	title,
	description,
	value,
	options,
	placeholder,
	placeholderIcon,
	onChange,
}: {
	title: string;
	description?: ReactNode;
	value: string;
	options: readonly SettingsSelectOption[];
	placeholder?: string;
	placeholderIcon?: ReactNode;
	onChange: (next: string) => void;
}) {
	const [open, setOpen] = useState(false);
	const items = options.map((option) => ({
		...option,
		value: option.value || EMPTY_VALUE,
	}));
	const hasEmptyOption = options.some((option) => option.value === "");
	const selected = value || (hasEmptyOption ? EMPTY_VALUE : null);
	const selectedItem = items.find((item) => item.value === selected);

	return (
		<Field className="flex min-w-0 flex-col gap-3 py-4 sm:flex-row sm:items-center sm:gap-6">
			<div className="min-w-0 flex-1">
				<FieldLabel className="block font-medium text-base text-foreground">
					{title}
				</FieldLabel>
				{description ? (
					<FieldDescription className="mt-0.5 max-w-prose text-pretty text-muted-foreground text-sm leading-relaxed">
						{description}
					</FieldDescription>
				) : null}
			</div>
			<Select
				items={items}
				open={open}
				onOpenChange={setOpen}
				value={selected}
				onValueChange={(next) => {
					if (next === null) return;
					onChange(next === EMPTY_VALUE ? "" : String(next));
				}}
				presentation="auto"
			>
				<SelectTrigger
					className={cn(
						"group/trigger flex h-11 w-full shrink-0 cursor-pointer items-center justify-between gap-2 rounded-full bg-card pr-3.5 pl-4.5 text-left font-medium text-foreground text-sm sm:w-64",
						"outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:bg-foreground/10",
					)}
				>
					{selected === null ? placeholderIcon : null}
					<SelectValueIcon className="flex shrink-0" />
					<SelectValue
						placeholder={placeholder}
						className="min-w-0 flex-1 truncate data-placeholder:text-muted-foreground"
					/>
					<ChevronDownGlyph18
						aria-hidden
						className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-out group-data-open/trigger:rotate-180 motion-reduce:transition-none"
					/>
				</SelectTrigger>
				<SelectContent
					align="start"
					sideOffset={-FIELD_HEIGHT}
					className="settings-select select-morph"
				>
					{/* The field, still in place. A press on it folds the list away. */}
					<button
						type="button"
						tabIndex={-1}
						aria-hidden
						onClick={() => setOpen(false)}
						className="select-morph-field settings-select-field justify-between gap-2 pr-3.5 pl-4.5 text-left font-medium text-foreground text-sm"
					>
						{selectedItem?.icon ?? (selectedItem ? null : placeholderIcon)}
						<span className="min-w-0 flex-1 truncate">
							{selectedItem?.label ?? placeholder}
						</span>
						<ChevronDownGlyph18
							aria-hidden
							className="select-morph-chevron size-4 shrink-0 text-muted-foreground"
						/>
					</button>
					{items.length > SEARCH_FROM ? (
						<SelectInput
							aria-label={`Search ${title.toLowerCase()}`}
							placeholder="Search"
							className="settings-select-search"
						/>
					) : null}
					<SelectEmpty className="px-3.5 py-6 text-center text-muted-foreground text-sm empty:-mt-1.5 empty:p-0">
						Nothing matches that search.
					</SelectEmpty>
					<SelectList className="settings-select-list" data-lenis-prevent>
						{items.map((item) => (
							<SelectItem
								key={item.value}
								value={item.value}
								label={item.label}
								className="settings-select-item"
							>
								{item.icon ? (
									<SelectItemIcon className="flex shrink-0">
										{item.icon}
									</SelectItemIcon>
								) : null}
								<span className="min-w-0 flex-1 truncate">{item.label}</span>
								<SelectItemIndicator>
									<CircleCheckGlyph18 aria-hidden className="size-4" />
								</SelectItemIndicator>
							</SelectItem>
						))}
					</SelectList>
				</SelectContent>
			</Select>
		</Field>
	);
}
