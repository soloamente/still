"use client";

import {
	IconSearchDialogCinema,
	IconSearchDialogGames,
	IconSearchDialogLists,
	IconSearchDialogMusic,
	IconSearchDialogPeople,
	IconSearchDialogTv,
} from "@still/ui/icons/search-dialog-glyphs";
import { cn } from "@still/ui/lib/utils";
import { Button } from "@ui-sdk/react/button";
import { motion, useReducedMotion } from "motion/react";

import { searchDialogKeyboardFocusActive } from "@/lib/search-dialog-keyboard-focus";
import type { SearchDialogResultMode } from "@/lib/search-dialog-results-copy";
import {
	SEARCH_DIALOG_TAB_PANE_ANIMATE,
	SEARCH_DIALOG_TAB_PANE_TRANSITION,
	searchDialogTabPaneInitial,
} from "@/lib/search-dialog-tab-pane-motion";

const SECTION_ICON = {
	movie: IconSearchDialogCinema,
	tv: IconSearchDialogTv,
	game: IconSearchDialogGames,
	music: IconSearchDialogMusic,
	people: IconSearchDialogPeople,
	lists: IconSearchDialogLists,
} satisfies Record<SearchDialogResultMode, typeof IconSearchDialogCinema>;

/**
 * Centered empty state for a ⌘K section. The dialog wraps its content, so this
 * padding sets how tall an empty section is.
 */
export function SearchDialogEmptyState({
	mode,
	title,
	description,
	action = null,
	actionPending = false,
	keyboardFocused = false,
}: {
	mode: SearchDialogResultMode;
	title: string;
	description: string;
	action?: { label: string; onPress: () => void } | null;
	/** Keeps the button's space while we find out which next step applies. */
	actionPending?: boolean;
	/** The button is the section's only result, at index 0, for arrow keys. */
	keyboardFocused?: boolean;
}) {
	const reduceMotion = useReducedMotion();
	const Icon = SECTION_ICON[mode];

	return (
		<motion.div
			className="flex flex-col items-center px-6 py-8 text-center"
			initial={searchDialogTabPaneInitial(reduceMotion)}
			animate={SEARCH_DIALOG_TAB_PANE_ANIMATE}
			transition={SEARCH_DIALOG_TAB_PANE_TRANSITION}
		>
			<span
				aria-hidden
				className="grid size-14 place-items-center rounded-[1.25rem] bg-card text-muted-foreground"
			>
				<Icon size={24} />
			</span>
			<p className="mt-4 text-balance font-semibold text-base text-foreground leading-snug">
				{title}
			</p>
			<p className="mt-1 max-w-xs text-pretty text-muted-foreground text-sm leading-relaxed">
				{description}
			</p>
			{action ? (
				<span
					className={cn(
						"mt-5 inline-flex rounded-full transition-opacity duration-150 motion-reduce:transition-none",
						actionPending && "invisible opacity-0",
						searchDialogKeyboardFocusActive(keyboardFocused),
					)}
				>
					<Button
						data-search-dialog-result-index={0}
						onClick={action.onPress}
						className="inline-flex h-10 cursor-pointer items-center justify-center rounded-full bg-card px-4 font-medium text-foreground text-sm outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-foreground/35 motion-reduce:transition-none [@media(hover:hover)]:hover:bg-foreground/10"
					>
						{action.label}
					</Button>
				</span>
			) : null}
		</motion.div>
	);
}
