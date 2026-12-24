"use client";

import { createContext, type ReactNode, use, useMemo } from "react";

import type { RoadmapItem } from "@/lib/roadmap";
import type { RoadmapVotes } from "@/lib/use-roadmap-votes";

type RoadmapActions = {
	votes: RoadmapVotes;
	/** Votes, or asks a guest to sign in and come back to this feature. */
	vote: (item: RoadmapItem) => void;
	open: (item: RoadmapItem) => void;
};

const RoadmapContext = createContext<RoadmapActions | null>(null);

/** Pass functions that stay the same: every row re-renders when one changes. */
export function RoadmapActionsProvider({
	votes,
	vote,
	open,
	children,
}: RoadmapActions & { children: ReactNode }) {
	const value = useMemo(() => ({ votes, vote, open }), [votes, vote, open]);
	return <RoadmapContext value={value}>{children}</RoadmapContext>;
}

export function useRoadmapActions(): RoadmapActions {
	const value = use(RoadmapContext);
	if (!value) throw new Error("useRoadmapActions needs RoadmapActionsProvider");
	return value;
}
