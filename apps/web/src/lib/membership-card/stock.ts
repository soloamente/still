import type { PlanTierId } from "@still/plans";

import { parseStaffRole } from "@/lib/staff-role-labels";

export type MembershipStockId = PlanTierId | "staff";

/** Lines pressed into the card. Each plan has its own. */
export type MembershipPattern = "ripples" | "strings" | "contours" | "rosette";

/** What one membership card is made of. Colours are `#rrggbb`: the shader reads them too. */
export interface MembershipStock {
	pattern: MembershipPattern;
	/** Printed gradient, top left to bottom right. */
	from: string;
	to: string;
	/** Foil on the Sense mark, and the light the raised lines catch. */
	foil: string;
	/** Colour of the card's cut edge. */
	edge: string;
	/** What the foil on the type brightens to, or darkens to on pale stock. */
	ink: string;
	/** 0..1 colour shift in a film where the light lands. Only the rarest plan has it. */
	film: number;
	/** 0..1 horizontal brushing, for metal stock. */
	brushed: number;
}

/** Four dark stocks that warm up with rarity, and pale steel for staff. */
export const MEMBERSHIP_STOCKS: Record<MembershipStockId, MembershipStock> = {
	still: {
		pattern: "ripples",
		from: "#15171b",
		to: "#46505f",
		foil: "#cdd6e0",
		edge: "#5b6675",
		ink: "#f2f4f7",
		film: 0,
		brushed: 0,
	},
	attuned: {
		pattern: "strings",
		from: "#190f0c",
		to: "#94401f",
		foil: "#f3b48c",
		edge: "#b4582f",
		ink: "#fdf3ed",
		film: 0,
		brushed: 0,
	},
	immersed: {
		pattern: "contours",
		from: "#17100a",
		to: "#86600f",
		foil: "#f6d983",
		edge: "#b38a25",
		ink: "#fdf8e8",
		film: 0,
		brushed: 0,
	},
	devoted: {
		pattern: "rosette",
		from: "#120b20",
		to: "#8d2a78",
		foil: "#f3b9ea",
		edge: "#b0459a",
		ink: "#fdf1fb",
		film: 0.6,
		brushed: 0,
	},
	staff: {
		pattern: "contours",
		from: "#dfe3ea",
		to: "#a3abbb",
		foil: "#5a6379",
		edge: "#7d8597",
		ink: "#14171e",
		film: 0,
		brushed: 1,
	},
};

/** Staff stock wins over the plan, the same rule portrait frames follow. */
export function membershipStockId(
	tier: PlanTierId,
	staffRole: unknown,
): MembershipStockId {
	return parseStaffRole(staffRole) ? "staff" : tier;
}

/** Same handle, same lines, so each member's card has its own pattern. */
export function membershipPatternSeed(handle: string): [number, number] {
	let hash = 2166136261;
	for (const char of handle.toLowerCase()) {
		hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 16777619) >>> 0;
	}
	return [(hash & 0xffff) / 256, (hash >>> 16) / 256];
}

/** "May 2026", or null when the account date is missing or unreadable. */
export function formatMemberSince(
	createdAt: Date | string | null | undefined,
): string | null {
	if (!createdAt) return null;
	const date = new Date(createdAt);
	if (Number.isNaN(date.getTime())) return null;
	return new Intl.DateTimeFormat("en-US", {
		month: "long",
		year: "numeric",
		timeZone: "UTC",
	}).format(date);
}
