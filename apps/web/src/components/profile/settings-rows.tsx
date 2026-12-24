"use client";

import { cn } from "@still/ui/lib/utils";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { type ReactNode, useId } from "react";

import {
	MeAccountContentReveal,
	MeAccountRevealItem,
} from "@/components/profile/me-account-content-reveal";
import {
	type SegmentedPillOption,
	SegmentedPillToolbar,
} from "@/components/ui/segmented-pill-toolbar";

/** Pill button on a `bg-background` settings group. */
export const SETTINGS_PILL_CLASS = cn(
	"inline-flex h-10 shrink-0 cursor-pointer select-none items-center justify-center gap-2 rounded-full bg-card px-4 font-medium text-foreground text-sm",
	"transition-[background-color,scale] duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100 [@media(hover:hover)]:hover:bg-foreground/10",
	"outline-none focus-visible:ring-2 focus-visible:ring-ring",
	"disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45 data-pending:opacity-70",
);

/** The one main action of a group, beside a `SETTINGS_PILL_CLASS` button. */
export const SETTINGS_PRIMARY_PILL_CLASS = cn(
	SETTINGS_PILL_CLASS,
	"bg-foreground text-background [@media(hover:hover)]:hover:bg-foreground/85",
);

const ROW_LABEL_CLASS = "font-medium text-base text-foreground";
const ROW_DESCRIPTION_CLASS =
	"mt-0.5 max-w-prose text-pretty text-muted-foreground text-sm leading-relaxed";

/** One settings section: a single readable column of groups. */
export function SettingsPage({ children }: { children: ReactNode }) {
	return (
		<MeAccountContentReveal className="mx-auto w-full max-w-3xl space-y-0">
			<MeAccountRevealItem className="flex flex-col gap-10 pb-24 md:pb-20">
				{children}
			</MeAccountRevealItem>
		</MeAccountContentReveal>
	);
}

/** Titled group of rows on one canvas panel. */
export function SettingsGroup({
	id,
	title,
	description,
	children,
	className,
}: {
	id?: string;
	title: string;
	description?: ReactNode;
	children: ReactNode;
	/** Panel classes, for groups that hold something other than rows. */
	className?: string;
}) {
	const titleId = useId();
	return (
		<section
			id={id}
			aria-labelledby={titleId}
			className="flex min-w-0 scroll-mt-24 flex-col gap-3"
		>
			<header className="px-5 sm:px-6">
				<h2
					id={titleId}
					className="font-semibold text-foreground text-lg tracking-tight"
				>
					{title}
				</h2>
				{description ? (
					<p className={ROW_DESCRIPTION_CLASS}>{description}</p>
				) : null}
			</header>
			<div
				className={cn(
					"min-w-0 rounded-mobbin-3xl bg-background px-5 py-1.5 sm:px-6 sm:py-2",
					className,
				)}
			>
				{children}
			</div>
		</section>
	);
}

/**
 * Text left, control right. `stacked` puts a wide control under the text on
 * phones; a switch or short button stays beside it.
 */
export function SettingsRow({
	title,
	description,
	leading,
	children,
	stacked = false,
}: {
	title: ReactNode;
	description?: ReactNode;
	leading?: ReactNode;
	children?: ReactNode;
	stacked?: boolean;
}) {
	return (
		<div
			className={cn(
				"flex min-w-0 gap-4 py-4",
				stacked
					? "flex-col sm:flex-row sm:items-center sm:gap-6"
					: "items-center sm:gap-6",
			)}
		>
			<div className="flex min-w-0 flex-1 items-center gap-4">
				{leading}
				<div className="min-w-0 flex-1">
					<p className={ROW_LABEL_CLASS}>{title}</p>
					{description ? (
						<div className={ROW_DESCRIPTION_CLASS}>{description}</div>
					) : null}
				</div>
			</div>
			{children ? (
				<div className="flex shrink-0 flex-wrap items-center gap-2">
					{children}
				</div>
			) : null}
		</div>
	);
}

/** On/off setting. The whole row is the target. */
export function SettingsSwitchRow({
	title,
	description,
	leading,
	checked,
	onChange,
	disabled = false,
}: {
	title: string;
	description?: ReactNode;
	/** Small picture of what the setting does. */
	leading?: ReactNode;
	checked: boolean;
	onChange: (next: boolean) => void;
	disabled?: boolean;
}) {
	return (
		<Field
			disabled={disabled}
			className="group/row relative flex min-w-0 items-center gap-4 py-4 sm:gap-6"
		>
			{leading}
			<div className="min-w-0 flex-1">
				<FieldLabel
					className={cn(
						ROW_LABEL_CLASS,
						"block after:absolute after:inset-0 after:content-['']",
						disabled ? "cursor-not-allowed opacity-55" : "cursor-pointer",
					)}
				>
					{title}
				</FieldLabel>
				{description ? (
					<FieldDescription className={ROW_DESCRIPTION_CLASS}>
						{description}
					</FieldDescription>
				) : null}
			</div>
			<Switch
				checked={checked}
				onCheckedChange={(next) => onChange(next)}
				className={cn(
					"group/switch relative inline-flex h-8 w-13 shrink-0 cursor-pointer items-center rounded-full p-1 outline-none",
					"bg-foreground/15 transition-colors duration-200 ease-out data-checked:bg-foreground motion-reduce:transition-none",
					"focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
					"data-disabled:cursor-not-allowed data-disabled:opacity-45",
				)}
			>
				<SwitchThumb
					className={cn(
						"block h-6 w-6 rounded-full bg-foreground/70 transition-[translate,width,background-color] duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
						"group-data-checked/switch:translate-x-5 group-data-checked/switch:bg-background",
						// Stretches toward the other side while pressed.
						"group-active/row:not-group-data-disabled/switch:w-7 group-data-checked/switch:group-active/row:not-group-data-disabled/switch:translate-x-4",
					)}
				/>
			</Switch>
		</Field>
	);
}

/** Pick one of a few named options. */
export function SettingsChoiceRow<T extends string>({
	id,
	title,
	description,
	value,
	options,
	onChange,
}: {
	id: string;
	title: string;
	description?: ReactNode;
	value: T;
	options: readonly SegmentedPillOption<T>[];
	onChange: (next: T) => void;
}) {
	return (
		<SettingsRow title={title} description={description} stacked>
			<SegmentedPillToolbar
				layoutId={id}
				aria-label={title}
				value={value}
				onChange={onChange}
				options={options}
				className="bg-card"
				indicatorClassName="bg-background"
			/>
		</SettingsRow>
	);
}
