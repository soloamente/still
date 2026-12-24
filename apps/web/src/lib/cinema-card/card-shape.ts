import type { CinemaCardLevelId } from "./levels";

/** The artwork's own units: a bank card's 85.6 × 54 mm. */
export const CARD_WIDTH = 1024;
export const CARD_HEIGHT = 646;
export const CARD_ASPECT = CARD_WIDTH / CARD_HEIGHT;

/**
 * How far the 3D canvas reaches past its box, above and below, as a share of the
 * box height: a card turned and tilted at once is much taller than one at rest.
 */
export const STAGE_BLEED = 0.45;

/** Where the ticket tears: the notches and the dashed line share it. */
export const TICKET_TEAR_X = 758;

const CORNER_RADIUS = 46;
const TICKET_RADIUS = 14;
const TICKET_NOTCH_RADIUS = 34;
/** Deluxe loses its top right corner, like a paper fare card. */
const CLIP = 104;
/** Bézier handle length that draws a quarter circle. */
const ARC = 0.5523;

/** What `Path2D` and `THREE.Shape` have in common. */
export interface OutlineSink {
	moveTo(x: number, y: number): unknown;
	lineTo(x: number, y: number): unknown;
	bezierCurveTo(
		x1: number,
		y1: number,
		x2: number,
		y2: number,
		x: number,
		y: number,
	): unknown;
}

/** Quarter circle from the current point, turning at the corner `(cx, cy)`. */
function corner(
	sink: OutlineSink,
	from: [number, number],
	turn: [number, number],
	to: [number, number],
): void {
	const mix = (a: number, b: number) => a + (b - a) * ARC;
	sink.lineTo(...from);
	sink.bezierCurveTo(
		mix(from[0], turn[0]),
		mix(from[1], turn[1]),
		mix(to[0], turn[0]),
		mix(to[1], turn[1]),
		...to,
	);
}

/** Half circle bitten out of the top (`side` 1) or bottom (`side` -1) edge. */
function notch(sink: OutlineSink, x: number, y: number, side: 1 | -1): void {
	const r = TICKET_NOTCH_RADIUS;
	corner(
		sink,
		[x - side * r, y],
		[x - side * r, y + side * r],
		[x, y + side * r],
	);
	corner(
		sink,
		[x, y + side * r],
		[x + side * r, y + side * r],
		[x + side * r, y],
	);
}

/** Traces a card's outline clockwise in artwork units, y pointing down. */
export function traceCardOutline(
	id: CinemaCardLevelId,
	sink: OutlineSink,
): void {
	const w = CARD_WIDTH;
	const h = CARD_HEIGHT;
	const isTicket = id === "ticket";
	const r = isTicket ? TICKET_RADIUS : CORNER_RADIUS;

	sink.moveTo(r, 0);
	if (isTicket) notch(sink, TICKET_TEAR_X, 0, 1);
	if (id === "deluxe") {
		sink.lineTo(w - CLIP, 0);
		sink.lineTo(w, CLIP);
	} else {
		corner(sink, [w - r, 0], [w, 0], [w, r]);
	}
	corner(sink, [w, h - r], [w, h], [w - r, h]);
	if (isTicket) notch(sink, TICKET_TEAR_X, h, -1);
	corner(sink, [r, h], [0, h], [0, h - r]);
	corner(sink, [0, r], [0, 0], [r, 0]);
}
