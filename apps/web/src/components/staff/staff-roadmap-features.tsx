"use client";

import { useState } from "react";

import { SettingsConfirmButton } from "@/components/profile/settings-confirm";
import { StillPopoverSelect } from "@/components/ui/still-popover-select";
import { errorCopy } from "@/lib/error-copy";
import {
	itemDateLabel,
	ROADMAP_STATUS_LABELS,
	votesLabel,
} from "@/lib/roadmap";
import {
	createRoadmapFeature,
	deleteRoadmapFeature,
	EMPTY_ROADMAP_DRAFT,
	mergeRoadmapFeature,
	type StaffRoadmapItem,
	updateRoadmapFeature,
} from "@/lib/staff-roadmap";
import { toast } from "@/lib/toast";

import { STAFF_SELECT_CLASSNAME, StaffRoadmapForm } from "./staff-roadmap-form";
import {
	StaffTable,
	type StaffTableColumn,
	StaffTableNote,
	StaffTableRow,
} from "./staff-table";

const COLUMNS: StaffTableColumn[] = [
	{ label: "Feature" },
	{ label: "Status" },
	{ label: "When" },
	{ label: "Votes", align: "right" },
	{ label: "Visibility", align: "right" },
];
const TEMPLATE =
	"minmax(0,2.4fr) minmax(0,1fr) minmax(0,1.2fr) minmax(0,0.6fr) minmax(0,0.9fr)";

/** Every feature, drafts included. A row opens its editor. */
export function StaffRoadmapFeatures({
	items,
	isAdding,
	onAddingEnd,
	onChanged,
}: {
	/** Null while loading. */
	items: StaffRoadmapItem[] | null;
	isAdding: boolean;
	onAddingEnd: () => void;
	onChanged: () => Promise<void>;
}) {
	const [openId, setOpenId] = useState<string | null>(null);

	const finish = async (message: string) => {
		toast.success(message);
		setOpenId(null);
		await onChanged();
	};

	return (
		<>
			{isAdding ? (
				<div className="pb-6">
					<StaffRoadmapForm
						initial={EMPTY_ROADMAP_DRAFT}
						submitLabel="Add feature"
						onCancel={onAddingEnd}
						onSubmit={async (draft) => {
							await createRoadmapFeature(draft);
							onAddingEnd();
							await finish(
								draft.isPublished ? "Feature published" : "Draft saved",
							);
						}}
					/>
				</div>
			) : null}
			<StaffTable template={TEMPLATE} columns={COLUMNS}>
				{items === null ? <StaffTableNote>Loading…</StaffTableNote> : null}
				{items?.length === 0 ? (
					<StaffTableNote>No features yet.</StaffTableNote>
				) : null}
				{items?.map((item) => (
					<StaffTableRow
						key={item.id}
						columns={COLUMNS}
						cells={[
							item.title,
							ROADMAP_STATUS_LABELS[item.status],
							itemDateLabel(item),
							item.votes,
							item.isPublished ? "Published" : "Draft",
						]}
						isSelected={openId === item.id}
						onSelect={() =>
							setOpenId((current) => (current === item.id ? null : item.id))
						}
					>
						<StaffRoadmapForm
							initial={item}
							submitLabel="Save changes"
							onSubmit={async (draft) => {
								await updateRoadmapFeature(item.id, draft);
								await finish("Feature saved");
							}}
						>
							{!item.isPublished && item.votes === 0 ? (
								<SettingsConfirmButton
									title="Delete this draft?"
									description={`"${item.title}" will be gone for good.`}
									confirmLabel="Delete draft"
									onConfirm={() =>
										runInDialog(async () => {
											await deleteRoadmapFeature(item.id);
											await finish("Draft deleted");
										}, "Couldn't delete the draft. Try again.")
									}
								>
									Delete draft
								</SettingsConfirmButton>
							) : null}
						</StaffRoadmapForm>
						<MergeFeature
							item={item}
							items={items}
							onMerged={() => finish("Features merged")}
						/>
					</StaffTableRow>
				))}
			</StaffTable>
		</>
	);
}

/** The dialog stays open when this throws, so the reason has to be shown. */
async function runInDialog(work: () => Promise<void>, fallback: string) {
	try {
		await work();
	} catch (error) {
		toast.error(errorCopy(error, fallback));
		throw error;
	}
}

function MergeFeature({
	item,
	items,
	onMerged,
}: {
	item: StaffRoadmapItem;
	items: readonly StaffRoadmapItem[];
	onMerged: () => Promise<void>;
}) {
	const [intoId, setIntoId] = useState("");
	const targets = items.filter(
		(other) => other.id !== item.id && other.isPublished,
	);
	const target = targets.find((other) => other.id === intoId);
	if (targets.length === 0) return null;
	return (
		<div className="flex flex-wrap items-center gap-3 px-4 pt-4 sm:px-5">
			<span className="text-muted-foreground text-sm">
				Same as another feature?
			</span>
			<StillPopoverSelect
				id={`merge-${item.id}`}
				value={intoId}
				options={targets.map((other) => ({
					value: other.id,
					label: other.title,
				}))}
				placeholder="Pick a feature"
				triggerClassName={STAFF_SELECT_CLASSNAME}
				listAriaLabel="Feature to merge into"
				onChange={setIntoId}
				wrapperClassName="w-72 max-w-full"
			/>
			{target ? (
				<SettingsConfirmButton
					title={`Merge into "${target.title}"?`}
					description={`${votesLabel(item.votes)} will move there, and "${item.title}" will leave the roadmap. This can't be undone.`}
					confirmLabel="Merge features"
					onConfirm={() =>
						runInDialog(async () => {
							await mergeRoadmapFeature(item.id, target.id);
							await onMerged();
						}, "Couldn't merge the features. Try again.")
					}
				>
					Merge
				</SettingsConfirmButton>
			) : null}
		</div>
	);
}
