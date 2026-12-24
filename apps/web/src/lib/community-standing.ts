type RankedPatron = {
	rank: number;
	userId: string;
	displayName: string;
	count: number;
};

export type CommunityStanding = {
	rank: number;
	count: number;
	/** The person one place away, when they are on a loaded page. */
	rival: {
		name: string;
		/** How far apart the two counts are. */
		gap: number;
		position: "ahead" | "behind";
	} | null;
};

/**
 * Where the viewer stands and who is next: the person above them, or the
 * runner-up when they lead. Null when they aren't on the board.
 */
export function resolveCommunityStanding(
	entries: readonly RankedPatron[],
	viewerUserId: string | null,
	offPage: { rank: number; count: number } | null = null,
): CommunityStanding | null {
	if (!viewerUserId) return null;
	const index = entries.findIndex((entry) => entry.userId === viewerUserId);
	if (index === -1) {
		return offPage && { ...offPage, rival: null };
	}
	const self = entries[index];
	const isLeading = index === 0;
	const other = isLeading ? entries[1] : entries[index - 1];
	return {
		rank: self.rank,
		count: self.count,
		rival: other
			? {
					name: other.displayName,
					gap: Math.abs(other.count - self.count),
					position: isLeading ? "behind" : "ahead",
				}
			: null,
	};
}

/** `1` → `1st`, `12` → `12th`, `23` → `23rd`. */
export function ordinal(value: number): string {
	const lastTwo = value % 100;
	if (lastTwo >= 11 && lastTwo <= 13) return `${value}th`;
	const suffix = { 1: "st", 2: "nd", 3: "rd" }[value % 10] ?? "th";
	return `${value}${suffix}`;
}
