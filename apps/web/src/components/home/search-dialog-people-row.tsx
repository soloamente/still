"use client";

import type { PlanTierId } from "@still/plans";
import { cn } from "@still/ui/lib/utils";

import { PatronPortraitWithAura } from "@/components/profile/patron-portrait-with-aura";
import { inferAnimatedFromProfileUrl } from "@/lib/profile-media";
import type { ProfileSearchRelationship } from "@/lib/profile-search-query";
import { searchDialogKeyboardFocusActive } from "@/lib/search-dialog-keyboard-focus";
import type { StaffRole } from "@/lib/staff-role-labels";

function relationshipLabel(
	relationship: ProfileSearchRelationship | undefined,
): string | null {
	if (relationship === "mutual") return "Mutual";
	if (relationship === "following") return "Following";
	return null;
}

/**
 * One patron row in the unified search dialog (results or suggestions).
 */
export function SearchDialogPeopleRow({
	handle,
	displayName,
	image,
	avatarIsAnimated,
	planTier = null,
	staffRole = null,
	relationship,
	metaLine,
	resultIndex,
	keyboardFocused = false,
	onSelect,
}: {
	handle: string;
	displayName: string;
	image: string | null;
	avatarIsAnimated?: boolean;
	planTier?: PlanTierId | string | null;
	staffRole?: StaffRole | null;
	relationship?: ProfileSearchRelationship;
	/** Secondary line under @handle — taste match stats, etc. */
	metaLine?: string | null;
	/** Arrow-key position in the dialog's results. */
	resultIndex?: number;
	keyboardFocused?: boolean;
	onSelect: () => void;
}) {
	const badge = relationshipLabel(relationship);

	return (
		<li
			className={cn(
				// One member fills the row; more sit side by side.
				"min-w-0 flex-1 basis-60 rounded-2xl",
				searchDialogKeyboardFocusActive(keyboardFocused),
			)}
		>
			<button
				type="button"
				data-search-dialog-result-index={resultIndex}
				onClick={onSelect}
				className={cn(
					"flex min-h-11 w-full items-center gap-3 rounded-2xl bg-card p-3 text-left outline-none",
					"transition-[scale] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none",
				)}
			>
				{/* Plan frames sit outside the photo; a fixed slot keeps names aligned. */}
				<span className="flex size-11 shrink-0 items-center justify-center">
					<PatronPortraitWithAura
						handle={handle}
						avatarUrl={image}
						name={displayName}
						width={44}
						height={44}
						className="size-11 shrink-0 rounded-full"
						isAnimated={inferAnimatedFromProfileUrl(image, avatarIsAnimated)}
						planTier={planTier}
						staffRole={staffRole}
					/>
				</span>
				<div className="min-w-0 flex-1">
					<p className="truncate font-semibold text-foreground text-sm leading-snug">
						{displayName}
					</p>
					<p className="truncate text-muted-foreground text-xs leading-snug">
						@{handle}
						{badge ? (
							<span className="text-muted-foreground/80"> · {badge}</span>
						) : null}
					</p>
					{metaLine ? (
						<p className="truncate text-[11px] text-muted-foreground/90 tabular-nums leading-snug">
							{metaLine}
						</p>
					) : null}
				</div>
			</button>
		</li>
	);
}
