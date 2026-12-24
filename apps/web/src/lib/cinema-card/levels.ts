/** Films-seen badge: one card that upgrades. Thresholds come from the server payload. */
export type CinemaCardLevelId =
	| "ticket"
	| "member"
	| "premium"
	| "deluxe"
	| "black"
	| "lifetime";

/** `GET /api/badges/me/cinema-card`, and `cinemaCard` on a profile. */
export interface CinemaCardData {
	films: number;
	levels: { id: CinemaCardLevelId; films: number; reachedAt: string | null }[];
}

export type CinemaCardLevel = CinemaCardData["levels"][number];

/** What the 3D card is made of. Lengths are in card heights. */
export interface CinemaCardMaterial {
	name: string;
	/** "your ticket", "your Premium card". */
	noun: string;
	thickness: number;
	/** Colour of the cut edge. */
	edge: string;
	edgeMetal: number;
	/** 0..1 clear plastic layer over the print. */
	clearcoat: number;
	/** 0..1 rainbow film. */
	iridescence: number;
}

export const CINEMA_CARD_MATERIALS: Record<
	CinemaCardLevelId,
	CinemaCardMaterial
> = {
	ticket: {
		name: "Ticket",
		noun: "ticket",
		thickness: 0.012,
		edge: "#e2d3ad",
		edgeMetal: 0,
		clearcoat: 0,
		iridescence: 0,
	},
	member: {
		name: "Member",
		noun: "Member card",
		thickness: 0.024,
		edge: "#e9e6de",
		edgeMetal: 0,
		clearcoat: 0.35,
		iridescence: 0,
	},
	premium: {
		name: "Premium",
		noun: "Premium card",
		thickness: 0.032,
		edge: "#e4002b",
		edgeMetal: 0,
		clearcoat: 0.6,
		iridescence: 0,
	},
	deluxe: {
		name: "Deluxe",
		noun: "Deluxe card",
		thickness: 0.036,
		edge: "#5b1fa6",
		edgeMetal: 0,
		clearcoat: 0.8,
		iridescence: 0,
	},
	black: {
		name: "Black",
		noun: "Black card",
		thickness: 0.042,
		edge: "#d9b566",
		edgeMetal: 1,
		clearcoat: 0,
		iridescence: 0,
	},
	lifetime: {
		name: "Lifetime",
		noun: "Lifetime card",
		thickness: 0.05,
		edge: "#dfe3ea",
		edgeMetal: 1,
		clearcoat: 0.4,
		iridescence: 1,
	},
};

/** Highest level reached, or null before the first film. */
export function currentCinemaCardLevel(
	card: CinemaCardData,
): CinemaCardLevel | null {
	return (
		card.levels.filter((level) => card.films >= level.films).at(-1) ?? null
	);
}

export function nextCinemaCardLevel(
	card: CinemaCardData,
): CinemaCardLevel | null {
	return card.levels.find((level) => card.films < level.films) ?? null;
}

/** 0..1 of the way from the current level to the next; 1 at the top. */
export function cinemaCardProgress(card: CinemaCardData): number {
	const next = nextCinemaCardLevel(card);
	if (!next) return 1;
	const from = currentCinemaCardLevel(card)?.films ?? 0;
	return (card.films - from) / (next.films - from);
}

export function formatFilms(count: number): string {
	return `${count.toLocaleString("en-US")} ${count === 1 ? "film" : "films"}`;
}

/** "28 more for Deluxe", or null at the top. */
export function cinemaCardNextLine(card: CinemaCardData): string | null {
	const next = nextCinemaCardLevel(card);
	if (!next) return null;
	const left = next.films - card.films;
	return `${left.toLocaleString("en-US")} more for ${CINEMA_CARD_MATERIALS[next.id].name}`;
}
