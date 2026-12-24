"use client";

import { SearchDialogPeopleRow } from "@/components/home/search-dialog-people-row";
import { SearchDialogListSkeleton } from "@/components/home/search-dialog-result-skeletons";
import type { ProfileSearchHit } from "@/lib/profile-search-query";

export function SearchDialogPeopleResults({
	hits,
	loading,
	onSelect,
	keyboardFocusedIndex = null,
	resultIndexBase = 0,
}: {
	hits: ProfileSearchHit[];
	loading: boolean;
	onSelect: (handle: string) => void;
	keyboardFocusedIndex?: number | null;
	resultIndexBase?: number;
}) {
	if (loading && hits.length === 0) {
		return (
			<div className="px-0.5 pb-2">
				<div className="mb-1 font-semibold text-[10px] text-muted-foreground uppercase tracking-wider">
					Members
				</div>
				<SearchDialogListSkeleton />
			</div>
		);
	}

	if (hits.length === 0) return null;

	return (
		<ul aria-label="Members" className="flex flex-wrap gap-2.5">
			{hits.map((hit, index) => {
				const resultIndex = resultIndexBase + index;
				return (
					<SearchDialogPeopleRow
						key={hit.userId}
						handle={hit.handle}
						displayName={hit.displayName}
						image={hit.image}
						avatarIsAnimated={hit.avatarIsAnimated}
						planTier={hit.planTier}
						staffRole={hit.staffRole}
						relationship={hit.relationship}
						resultIndex={resultIndex}
						keyboardFocused={keyboardFocusedIndex === resultIndex}
						onSelect={() => onSelect(hit.handle)}
					/>
				);
			})}
		</ul>
	);
}
