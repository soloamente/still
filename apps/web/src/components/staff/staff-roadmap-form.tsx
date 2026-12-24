"use client";

import { Button } from "@still/ui/components/button";
import { Input } from "@still/ui/components/input";
import { Label } from "@still/ui/components/label";
import { Textarea } from "@still/ui/components/textarea";
import { cn } from "@still/ui/lib/utils";
import { type FormEvent, type ReactNode, useId, useState } from "react";

import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { StillPopoverSelect } from "@/components/ui/still-popover-select";
import { errorCopy } from "@/lib/error-copy";
import {
	ROADMAP_STATUS_IDS,
	ROADMAP_STATUS_LABELS,
	type RoadmapStatus,
} from "@/lib/roadmap";
import type { RoadmapDraft } from "@/lib/staff-roadmap";
import {
	periodOptions,
	releaseMonthOptions,
} from "@/lib/staff-roadmap-options";

import {
	STAFF_BUTTON_CLASSNAME,
	STAFF_DETAIL_CARD_CLASSNAME,
	STAFF_FIELD_CLASSNAME,
	STAFF_SEGMENTED_CLASSNAMES,
} from "./staff-text-filter";

const NO_DATE = "none";
/** Dropdowns sit on the same quiet fill as the text fields. */
export const STAFF_SELECT_CLASSNAME =
	"rounded-xl bg-foreground/[0.05] text-sm focus-visible:bg-foreground/[0.05] focus-visible:ring-1 focus-visible:ring-foreground/20";
const STATUS_OPTIONS = ROADMAP_STATUS_IDS.map((id) => ({
	id,
	label: ROADMAP_STATUS_LABELS[id],
}));
const VISIBILITY_OPTIONS = [
	{ id: "draft", label: "Draft" },
	{ id: "published", label: "Published" },
] as const;

function Field({
	label,
	htmlFor,
	className,
	children,
}: {
	label: string;
	htmlFor?: string;
	className?: string;
	children: ReactNode;
}) {
	return (
		<div className={cn("grid content-start gap-2", className)}>
			{htmlFor ? (
				<Label htmlFor={htmlFor}>{label}</Label>
			) : (
				<span className="font-medium text-sm">{label}</span>
			)}
			{children}
		</div>
	);
}

/** One feature's fields. Used to add, edit, and turn a suggestion into one. */
export function StaffRoadmapForm({
	initial,
	submitLabel,
	canDraft = true,
	onSubmit,
	onCancel,
	children,
}: {
	initial: RoadmapDraft;
	submitLabel: string;
	/** A suggestion is always published when it's added. */
	canDraft?: boolean;
	onSubmit: (draft: RoadmapDraft) => Promise<void>;
	onCancel?: () => void;
	/** Extra actions beside the save button. */
	children?: ReactNode;
}) {
	const id = useId();
	const [draft, setDraft] = useState(initial);
	const [now] = useState(() => new Date());
	const [isSaving, setIsSaving] = useState(false);
	const [problem, setProblem] = useState<string | null>(null);
	const set = (changes: Partial<RoadmapDraft>) => {
		setProblem(null);
		setDraft((previous) => ({ ...previous, ...changes }));
	};

	const submit = async (event: FormEvent) => {
		event.preventDefault();
		if (isSaving) return;
		setIsSaving(true);
		setProblem(null);
		try {
			await onSubmit(draft);
		} catch (error) {
			setProblem(errorCopy(error, "Couldn't save the feature. Try again."));
		} finally {
			setIsSaving(false);
		}
	};

	return (
		<form
			onSubmit={submit}
			className={cn(STAFF_DETAIL_CARD_CLASSNAME, "whitespace-normal")}
		>
			<div className="grid gap-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
				<Field label="Title" htmlFor={`${id}-title`}>
					<Input
						id={`${id}-title`}
						value={draft.title}
						maxLength={80}
						onChange={(event) => set({ title: event.target.value })}
						className={STAFF_FIELD_CLASSNAME}
					/>
				</Field>
				<Field label="Area (optional)" htmlFor={`${id}-area`}>
					<Input
						id={`${id}-area`}
						value={draft.area ?? ""}
						maxLength={30}
						onChange={(event) => set({ area: event.target.value })}
						className={STAFF_FIELD_CLASSNAME}
					/>
				</Field>
			</div>
			<Field label="Summary, in one sentence" htmlFor={`${id}-summary`}>
				<Input
					id={`${id}-summary`}
					value={draft.summary}
					maxLength={200}
					onChange={(event) => set({ summary: event.target.value })}
					className={STAFF_FIELD_CLASSNAME}
				/>
			</Field>
			<Field label="Details (optional)" htmlFor={`${id}-details`}>
				<Textarea
					id={`${id}-details`}
					value={draft.details ?? ""}
					maxLength={2000}
					rows={4}
					onChange={(event) => set({ details: event.target.value })}
					className={STAFF_FIELD_CLASSNAME}
				/>
			</Field>
			<Field label="Status">
				<SegmentedPillToolbar<RoadmapStatus>
					layoutId={`${id}-status`}
					aria-label="Status"
					value={draft.status}
					options={STATUS_OPTIONS}
					onChange={(status) => set({ status })}
					{...STAFF_SEGMENTED_CLASSNAMES}
				/>
			</Field>
			<DateFields id={id} draft={draft} now={now} onChange={set} />
			<div className="grid gap-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
				<Field label="Private note (staff only)" htmlFor={`${id}-note`}>
					<Textarea
						id={`${id}-note`}
						value={draft.staffNote ?? ""}
						maxLength={1000}
						rows={2}
						onChange={(event) => set({ staffNote: event.target.value })}
						className={STAFF_FIELD_CLASSNAME}
					/>
				</Field>
				<Field label="Order (lowest first)" htmlFor={`${id}-order`}>
					<Input
						id={`${id}-order`}
						type="number"
						step={1}
						value={draft.sortOrder}
						onChange={(event) =>
							set({ sortOrder: Math.trunc(event.target.valueAsNumber || 0) })
						}
						className={cn(STAFF_FIELD_CLASSNAME, "tabular-nums")}
					/>
				</Field>
			</div>
			{canDraft ? (
				<Field label="Visibility">
					<SegmentedPillToolbar
						layoutId={`${id}-visibility`}
						aria-label="Visibility"
						value={draft.isPublished ? "published" : "draft"}
						options={VISIBILITY_OPTIONS}
						onChange={(next) => set({ isPublished: next === "published" })}
						{...STAFF_SEGMENTED_CLASSNAMES}
					/>
				</Field>
			) : null}
			{problem ? (
				<p role="alert" className="text-destructive text-sm">
					{problem}
				</p>
			) : null}
			<div className="flex flex-wrap items-center gap-2">
				<Button
					type="submit"
					disabled={isSaving}
					className={cn(STAFF_BUTTON_CLASSNAME, "min-w-32")}
				>
					{isSaving ? "Saving…" : submitLabel}
				</Button>
				{onCancel ? (
					<Button
						type="button"
						variant="ghost"
						onClick={onCancel}
						className={STAFF_BUTTON_CLASSNAME}
					>
						Cancel
					</Button>
				) : null}
				{children}
			</div>
		</form>
	);
}

/** Ideas have no date, released features have a month, the rest a period. */
function DateFields({
	id,
	draft,
	now,
	onChange,
}: {
	id: string;
	draft: RoadmapDraft;
	now: Date;
	onChange: (changes: Partial<RoadmapDraft>) => void;
}) {
	if (draft.status === "exploring") return null;
	const start = [
		{ value: NO_DATE, label: "No date yet" },
		...periodOptions(now, draft.startPeriod),
	];
	const end = [
		{ value: NO_DATE, label: "Same as the start" },
		...periodOptions(now, draft.endPeriod),
	];
	return (
		<div className="grid gap-5 sm:grid-cols-3">
			<Field label="Starts" htmlFor={`${id}-start`}>
				<StillPopoverSelect
					id={`${id}-start`}
					placeholder="No date yet"
					triggerClassName={STAFF_SELECT_CLASSNAME}
					value={draft.startPeriod ?? NO_DATE}
					options={start}
					listAriaLabel="Starts"
					onChange={(value) =>
						onChange(
							value === NO_DATE
								? { startPeriod: null, endPeriod: null }
								: { startPeriod: value },
						)
					}
				/>
			</Field>
			{draft.startPeriod ? (
				<Field label="Ends" htmlFor={`${id}-end`}>
					<StillPopoverSelect
						id={`${id}-end`}
						placeholder="Same as the start"
						triggerClassName={STAFF_SELECT_CLASSNAME}
						value={draft.endPeriod ?? NO_DATE}
						options={end}
						listAriaLabel="Ends"
						onChange={(value) =>
							onChange({ endPeriod: value === NO_DATE ? null : value })
						}
					/>
				</Field>
			) : null}
			{draft.status === "released" ? (
				<Field label="Released in" htmlFor={`${id}-released`}>
					<StillPopoverSelect
						id={`${id}-released`}
						placeholder="Pick a month"
						triggerClassName={STAFF_SELECT_CLASSNAME}
						value={draft.releasedMonth ?? now.toISOString().slice(0, 7)}
						options={releaseMonthOptions(now, draft.releasedMonth)}
						listAriaLabel="Released in"
						onChange={(releasedMonth) => onChange({ releasedMonth })}
					/>
				</Field>
			) : null}
		</div>
	);
}
