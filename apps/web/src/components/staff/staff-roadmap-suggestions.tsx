"use client";

import { Button } from "@still/ui/components/button";
import { Label } from "@still/ui/components/label";
import { Textarea } from "@still/ui/components/textarea";
import { cn } from "@still/ui/lib/utils";
import { useCallback, useEffect, useId, useState } from "react";

import { StillPopoverSelect } from "@/components/ui/still-popover-select";
import { errorCopy } from "@/lib/error-copy";
import { formatDistanceToNowStrict } from "@/lib/format";
import {
	addRoadmapSuggestion,
	declineRoadmapSuggestion,
	EMPTY_ROADMAP_DRAFT,
	fetchRoadmapSuggestions,
	mergeRoadmapSuggestion,
	type StaffRoadmapItem,
	type StaffRoadmapSuggestion,
	type SuggestionStatus,
} from "@/lib/staff-roadmap";
import { toast } from "@/lib/toast";

import { STAFF_SELECT_CLASSNAME, StaffRoadmapForm } from "./staff-roadmap-form";
import {
	StaffTable,
	type StaffTableColumn,
	StaffTableNote,
	StaffTableRow,
} from "./staff-table";
import {
	STAFF_BUTTON_CLASSNAME,
	STAFF_DETAIL_CARD_CLASSNAME,
	STAFF_FIELD_CLASSNAME,
} from "./staff-text-filter";

const COLUMNS: StaffTableColumn[] = [
	{ label: "Suggestion" },
	{ label: "From" },
	{ label: "When", align: "right" },
];
const TEMPLATE = "minmax(0,2.4fr) minmax(0,1.2fr) minmax(0,0.9fr)";

function sender(row: StaffRoadmapSuggestion): string {
	if (row.handle) return `@${row.handle}`;
	return row.displayName ?? "Unknown";
}

/** What people asked for. Pending ones can be added, merged or declined. */
export function StaffRoadmapSuggestions({
	status,
	items,
	onChanged,
}: {
	status: SuggestionStatus;
	/** Features a suggestion can be merged into. */
	items: readonly StaffRoadmapItem[];
	onChanged: () => Promise<void>;
}) {
	const [rows, setRows] = useState<StaffRoadmapSuggestion[] | null>(null);
	const [openId, setOpenId] = useState<string | null>(null);

	const load = useCallback(async () => {
		try {
			return await fetchRoadmapSuggestions(status);
		} catch (error) {
			toast.error(errorCopy(error, "Couldn't load suggestions. Try again."));
			return [];
		}
	}, [status]);

	useEffect(() => {
		let isCurrent = true;
		setRows(null);
		setOpenId(null);
		void load().then((next) => {
			if (isCurrent) setRows(next);
		});
		return () => {
			isCurrent = false;
		};
	}, [load]);

	const finish = async (message: string) => {
		toast.success(message);
		setOpenId(null);
		const [next] = await Promise.all([load(), onChanged()]);
		setRows(next);
	};

	return (
		<StaffTable template={TEMPLATE} columns={COLUMNS}>
			{rows === null ? <StaffTableNote>Loading…</StaffTableNote> : null}
			{rows?.length === 0 ? (
				<StaffTableNote>Nothing here.</StaffTableNote>
			) : null}
			{rows?.map((row) => (
				<StaffTableRow
					key={row.id}
					columns={COLUMNS}
					cells={[
						row.title,
						sender(row),
						`${formatDistanceToNowStrict(new Date(row.createdAt))} ago`,
					]}
					isSelected={openId === row.id}
					onSelect={() =>
						setOpenId((current) => (current === row.id ? null : row.id))
					}
				>
					<SuggestionDetail row={row} items={items} onDone={finish} />
				</StaffTableRow>
			))}
		</StaffTable>
	);
}

function SuggestionDetail({
	row,
	items,
	onDone,
}: {
	row: StaffRoadmapSuggestion;
	items: readonly StaffRoadmapItem[];
	onDone: (message: string) => Promise<void>;
}) {
	const id = useId();
	const [isAdding, setIsAdding] = useState(false);
	const [itemId, setItemId] = useState("");
	const [note, setNote] = useState("");
	const [isBusy, setIsBusy] = useState(false);

	const answer = async (work: () => Promise<unknown>, message: string) => {
		if (isBusy) return;
		setIsBusy(true);
		try {
			await work();
			await onDone(message);
		} catch (error) {
			toast.error(
				errorCopy(error, "Couldn't answer the suggestion. Try again."),
			);
		} finally {
			setIsBusy(false);
		}
	};

	if (isAdding) {
		return (
			<StaffRoadmapForm
				initial={{ ...EMPTY_ROADMAP_DRAFT, title: row.title }}
				submitLabel="Add to roadmap"
				canDraft={false}
				onCancel={() => setIsAdding(false)}
				onSubmit={async (draft) => {
					await addRoadmapSuggestion(row.id, draft);
					await onDone("Added to the roadmap");
				}}
			/>
		);
	}

	return (
		<div className={cn(STAFF_DETAIL_CARD_CLASSNAME, "whitespace-normal")}>
			<div className="grid gap-2">
				<p className="font-medium text-base">{row.title}</p>
				<p className="wrap-anywhere max-w-[70ch] whitespace-pre-line text-foreground/75 text-sm leading-relaxed">
					{row.details ?? "No explanation given."}
				</p>
			</div>
			{row.status === "pending" ? (
				<>
					<div className="flex flex-wrap items-center gap-3">
						<Button
							type="button"
							disabled={isBusy}
							onClick={() => setIsAdding(true)}
							className={STAFF_BUTTON_CLASSNAME}
						>
							Add to roadmap
						</Button>
						<StillPopoverSelect
							id={`${id}-merge`}
							value={itemId}
							options={items
								.filter((item) => item.isPublished)
								.map((item) => ({ value: item.id, label: item.title }))}
							placeholder="Already on the roadmap as"
							triggerClassName={STAFF_SELECT_CLASSNAME}
							listAriaLabel="Feature to merge into"
							onChange={setItemId}
							wrapperClassName="w-72 max-w-full"
						/>
						{itemId ? (
							<Button
								type="button"
								variant="secondary"
								disabled={isBusy}
								onClick={() =>
									answer(
										() => mergeRoadmapSuggestion(row.id, itemId),
										"Suggestion merged",
									)
								}
								className={STAFF_BUTTON_CLASSNAME}
							>
								Merge
							</Button>
						) : null}
					</div>
					<div className="grid gap-2">
						<Label htmlFor={`${id}-note`}>Reason they'll see</Label>
						<Textarea
							id={`${id}-note`}
							value={note}
							maxLength={400}
							rows={2}
							onChange={(event) => setNote(event.target.value)}
							className={STAFF_FIELD_CLASSNAME}
						/>
						<Button
							type="button"
							variant="secondary"
							disabled={isBusy}
							onClick={() =>
								answer(
									() => declineRoadmapSuggestion(row.id, note.trim()),
									"Suggestion declined",
								)
							}
							className={cn(STAFF_BUTTON_CLASSNAME, "justify-self-start")}
						>
							Decline
						</Button>
					</div>
				</>
			) : (
				<p className="text-muted-foreground text-sm">
					{row.itemTitle
						? `Now on the roadmap as "${row.itemTitle}".`
						: (row.replyNote ?? "Declined without a reason.")}
				</p>
			)}
		</div>
	);
}
