"use client";

import { useCallback, useEffect, useState } from "react";

import { errorCopy } from "@/lib/error-copy";
import {
	fetchStaffRoadmapItems,
	type StaffRoadmapItem,
	type SuggestionStatus,
} from "@/lib/staff-roadmap";
import { toast } from "@/lib/toast";

import { StaffRoadmapFeatures } from "./staff-roadmap-features";
import { StaffRoadmapSuggestions } from "./staff-roadmap-suggestions";
import {
	StaffSmallFilter,
	StaffTextAction,
	StaffToolbarRow,
} from "./staff-text-filter";

type Mode = "features" | "suggestions";

const MODES = [
	{ id: "features", label: "Features" },
	{ id: "suggestions", label: "Suggestions" },
] as const satisfies readonly { id: Mode; label: string }[];

const SUGGESTION_FILTERS = [
	{ id: "pending", label: "Pending" },
	{ id: "added", label: "Added" },
	{ id: "merged", label: "Merged" },
	{ id: "declined", label: "Declined" },
] as const satisfies readonly { id: SuggestionStatus; label: string }[];

/** Edits the public roadmap and answers suggestions. Owner and Admin only. */
export function StaffRoadmapPanel() {
	const [mode, setMode] = useState<Mode>("features");
	const [status, setStatus] = useState<SuggestionStatus>("pending");
	const [items, setItems] = useState<StaffRoadmapItem[] | null>(null);
	const [isAdding, setIsAdding] = useState(false);

	const load = useCallback(async () => {
		try {
			setItems(await fetchStaffRoadmapItems());
		} catch (error) {
			toast.error(errorCopy(error, "Couldn't load the roadmap. Try again."));
			setItems((previous) => previous ?? []);
		}
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	return (
		<>
			<StaffToolbarRow
				start={
					<StaffSmallFilter
						aria-label="Roadmap section"
						value={mode}
						options={MODES}
						onChange={setMode}
					/>
				}
				end={
					mode === "features" ? (
						<StaffTextAction onClick={() => setIsAdding(true)}>
							New feature
						</StaffTextAction>
					) : (
						<StaffSmallFilter
							aria-label="Suggestion status"
							value={status}
							options={SUGGESTION_FILTERS}
							onChange={setStatus}
						/>
					)
				}
			/>
			{mode === "features" ? (
				<StaffRoadmapFeatures
					items={items}
					isAdding={isAdding}
					onAddingEnd={() => setIsAdding(false)}
					onChanged={load}
				/>
			) : (
				<StaffRoadmapSuggestions
					status={status}
					items={items ?? []}
					onChanged={load}
				/>
			)}
		</>
	);
}
