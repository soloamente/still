import { APP_NAME } from "../app-brand";
import {
	CARD_HEIGHT,
	CARD_WIDTH,
	TICKET_TEAR_X,
	traceCardOutline,
} from "./card-shape";
import {
	CINEMA_CARD_MATERIALS,
	type CinemaCardData,
	type CinemaCardLevelId,
	formatFilms,
} from "./levels";

/**
 * Every face is drawn twice by the same code: `print` is what you see, `surface`
 * is how it shines (red = rainbow film, green = roughness, blue = metal, the
 * channels three.js reads).
 */
export type ArtworkPass = "print" | "surface";

/** `ink` is gloss printed on bare metal. */
type Finish = "matte" | "satin" | "gloss" | "ink" | "foil" | "metal";

const FINISH: Record<Finish, { roughness: number; metal: number }> = {
	matte: { roughness: 0.88, metal: 0 },
	satin: { roughness: 0.55, metal: 0 },
	gloss: { roughness: 0.26, metal: 0 },
	ink: { roughness: 0.26, metal: 0 },
	foil: { roughness: 0.24, metal: 1 },
	metal: { roughness: 0.3, metal: 1 },
};

interface Pen {
	ctx: CanvasRenderingContext2D;
	pass: ArtworkPass;
	family: string;
	/** Fill for the current pass. */
	ink(color: string | CanvasGradient, finish: Finish): string | CanvasGradient;
}

export interface ArtworkBack {
	handle: string | null;
	card: CinemaCardData;
}

function makePen(
	ctx: CanvasRenderingContext2D,
	pass: ArtworkPass,
	family: string,
): Pen {
	return {
		ctx,
		pass,
		family,
		ink: (color, finish) => {
			if (pass === "print") return color;
			const { roughness, metal } = FINISH[finish];
			const shine = Math.round(metal * 255);
			return `rgb(${shine} ${Math.round(roughness * 255)} ${shine})`;
		},
	};
}

function flood(pen: Pen, color: string | CanvasGradient, finish: Finish): void {
	pen.ctx.fillStyle = pen.ink(color, finish);
	pen.ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
}

function band(
	pen: Pen,
	color: string,
	finish: Finish,
	y: number,
	height: number,
): void {
	pen.ctx.fillStyle = pen.ink(color, finish);
	pen.ctx.fillRect(0, y, CARD_WIDTH, height);
}

const INK_SPREAD = 2.4;

interface TypeStyle {
	size: number;
	weight?: number;
	/** Letter spacing in ems. */
	tracking?: number;
	align?: CanvasTextAlign;
	color: string | CanvasGradient;
	finish?: Finish;
	/** Shrinks to stay inside this width. */
	maxWidth?: number;
}

function type(
	{ ctx, pass, family, ink }: Pen,
	text: string,
	x: number,
	y: number,
	style: TypeStyle,
): void {
	const setSize = (size: number) => {
		ctx.font = `${style.weight ?? 600} ${size}px ${family}`;
		// Not in older Safari; the type is then a little wider and still fits.
		if ("letterSpacing" in ctx) {
			ctx.letterSpacing = `${(style.tracking ?? 0) * size}px`;
		}
	};
	setSize(style.size);
	if (style.maxWidth) {
		const width = ctx.measureText(text).width;
		if (width > style.maxWidth) setSize((style.size * style.maxWidth) / width);
	}
	ctx.textAlign = style.align ?? "left";
	ctx.textBaseline = "alphabetic";
	ctx.fillStyle = ink(style.color, style.finish ?? "satin");
	ctx.fillText(text, x, y);
	if (pass === "print" && style.finish === "ink") {
		// Ink spreads past the shine map's edge, or bare metal shows as a pale rim.
		ctx.strokeStyle = ink(style.color, "ink");
		ctx.lineWidth = Math.min(INK_SPREAD, style.size * 0.03);
		ctx.lineJoin = "round";
		ctx.strokeText(text, x, y);
	}
}

const REEL_HOLES = 5;

/** Film reel: a disc with holes punched through it. */
function reelMark(
	{ ctx, ink }: Pen,
	x: number,
	y: number,
	radius: number,
	color: string | CanvasGradient,
	finish: Finish = "satin",
): void {
	const punch = (cx: number, cy: number, r: number) => {
		ctx.moveTo(cx + r, cy);
		ctx.arc(cx, cy, r, 0, Math.PI * 2);
	};
	ctx.fillStyle = ink(color, finish);
	ctx.beginPath();
	punch(x, y, radius);
	punch(x, y, radius * 0.11);
	for (let hole = 0; hole < REEL_HOLES; hole++) {
		const angle = (hole / REEL_HOLES) * Math.PI * 2 - Math.PI / 2;
		punch(
			x + Math.cos(angle) * radius * 0.58,
			y + Math.sin(angle) * radius * 0.58,
			radius * 0.24,
		);
	}
	ctx.fill("evenodd");
}

const BRAND = `${APP_NAME} Cinema`;

function drawTicketBase(pen: Pen): void {
	const { ctx, ink } = pen;
	flood(pen, "#f3e5c3", "matte");
	ctx.strokeStyle = ink("#b59d68", "matte");
	ctx.lineWidth = 6;
	ctx.setLineDash([14, 18]);
	ctx.beginPath();
	ctx.moveTo(TICKET_TEAR_X, 58);
	ctx.lineTo(TICKET_TEAR_X, CARD_HEIGHT - 50);
	ctx.stroke();
	ctx.setLineDash([]);
}

function drawTicket(pen: Pen): void {
	const { ctx, ink } = pen;
	drawTicketBase(pen);
	const red = "#df2a18";
	type(pen, "admit", 38, 226, {
		size: 250,
		weight: 700,
		tracking: -0.055,
		color: red,
		finish: "matte",
	});
	type(pen, "one", 38, 428, {
		size: 250,
		weight: 700,
		tracking: -0.055,
		color: red,
		finish: "matte",
	});
	ctx.fillStyle = ink(red, "matte");
	ctx.fillRect(0, 500, TICKET_TEAR_X - 22, 90);
	type(pen, BRAND, 46, 560, { size: 44, color: "#f3e5c3", finish: "matte" });
	reelMark(pen, 891, 190, 82, red, "matte");
	ctx.save();
	ctx.translate(924, 590);
	ctx.rotate(-Math.PI / 2);
	type(pen, "row A  seat 1", 0, 0, {
		size: 44,
		color: "#3b2d14",
		finish: "matte",
	});
	ctx.restore();
}

/** A projector beam: bands of light fanning out from the lens. */
function drawMember(pen: Pen): void {
	const { ctx, ink } = pen;
	flood(pen, "#1560a8", "satin");
	const lens = { x: 902, y: 78 };
	const floor = CARD_HEIGHT + 10;
	const bands: [string, number, number][] = [
		["#0c3a6b", -900, -420],
		["#f6b71a", -420, -120],
		["#f07a24", -120, 170],
		["#e23b2e", 170, 450],
		["#6a2a7b", 450, 720],
	];
	for (const [color, from, to] of bands) {
		ctx.fillStyle = ink(color, "satin");
		ctx.beginPath();
		ctx.moveTo(lens.x, lens.y);
		ctx.lineTo(from, floor);
		ctx.lineTo(to, floor);
		ctx.fill();
	}
	band(pen, "#ece9e1", "satin", 0, 156);
	type(pen, "member", 46, 106, { size: 88, tracking: -0.03, color: "#17181a" });
	reelMark(pen, lens.x + 30, 78, 40, "#e23b2e");
	type(pen, BRAND, 978, 596, { size: 40, align: "right", color: "#dbe8f5" });
}

/** Film running off its reel, in two colours. */
function drawPremium(pen: Pen): void {
	const { ctx, ink } = pen;
	flood(pen, "#d8d7d2", "satin");
	const strip = 74;
	ctx.lineWidth = strip + 1;
	for (const [index, color] of ["#e4002b", "#ff8fbf"].entries()) {
		const inset = index * strip;
		ctx.strokeStyle = ink(color, "gloss");
		ctx.beginPath();
		ctx.moveTo(262 + inset, -20);
		ctx.lineTo(262 + inset, 230);
		ctx.arc(480, 230, 218 - inset, Math.PI, Math.PI / 2, true);
		ctx.lineTo(CARD_WIDTH + 20, 448 - inset);
		ctx.stroke();
	}
	band(pen, "#0f0f10", "satin", 530, CARD_HEIGHT - 530);
	type(pen, "premium", 984, 232, {
		size: 168,
		tracking: -0.055,
		align: "right",
		color: "#0f0f10",
		maxWidth: 560,
	});
	reelMark(pen, 110, 112, 58, "#0f0f10");
	type(pen, BRAND, 50, 604, { size: 42, color: "#f1f0ec" });
}

function drawDeluxe(pen: Pen): void {
	flood(pen, "#efa81c", "gloss");
	type(pen, "deluxe", -8, 366, {
		size: 372,
		weight: 700,
		tracking: -0.075,
		color: "#5b1fa6",
		finish: "gloss",
		maxWidth: 1024,
	});
	band(pen, "#0b0b0c", "gloss", 424, 118);
	reelMark(pen, 74, 591, 32, "#2c1b00", "gloss");
	type(pen, BRAND, 124, 604, { size: 42, color: "#2c1b00", finish: "gloss" });
	type(pen, "this side up", 980, 604, {
		size: 34,
		align: "right",
		color: "#2c1b00",
		finish: "gloss",
	});
}

function goldInk(ctx: CanvasRenderingContext2D): CanvasGradient {
	const gold = ctx.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
	gold.addColorStop(0, "#f2dc9c");
	gold.addColorStop(0.45, "#d3ab55");
	gold.addColorStop(0.7, "#f0d68f");
	gold.addColorStop(1, "#c1953f");
	return gold;
}

/** A reel seen from the side of the screen, all foil rings. */
function drawBlack(pen: Pen): void {
	const { ctx, ink } = pen;
	flood(pen, "#101012", "matte");
	const gold = goldInk(ctx);
	ctx.strokeStyle = ink(gold, "foil");
	for (let ring = 0; ring < 9; ring++) {
		ctx.lineWidth = 15 - ring * 0.9;
		ctx.beginPath();
		ctx.arc(850, 560, 62 + ring * 42, 0, Math.PI * 2);
		ctx.stroke();
	}
	type(pen, "black", 44, 178, {
		size: 184,
		tracking: -0.055,
		color: gold,
		finish: "foil",
	});
	type(pen, BRAND, 50, 596, { size: 42, color: gold, finish: "foil" });
}

/** Light spreading from the screen, on bare metal. */
function drawLifetime(pen: Pen): void {
	const { ctx, ink } = pen;
	const metal = ctx.createLinearGradient(0, CARD_HEIGHT, CARD_WIDTH, 0);
	for (const [stop, color] of [
		[0, "#bfe9f2"],
		[0.22, "#d9d2fb"],
		[0.44, "#fbd3e6"],
		[0.62, "#fdeec4"],
		[0.8, "#c9f3dc"],
		[1, "#cfd6f8"],
	] as const) {
		metal.addColorStop(stop, color);
	}
	flood(pen, metal, "metal");
	const rays = 44;
	ctx.fillStyle =
		pen.pass === "print" ? "rgb(255 255 255 / 0.3)" : ink("", "foil");
	for (let ray = 0; ray < rays; ray += 2) {
		const angle = (ray / rays) * Math.PI * 2;
		const spread = Math.PI / rays;
		ctx.beginPath();
		ctx.moveTo(512, 720);
		ctx.lineTo(
			512 + Math.cos(angle - spread) * 1400,
			720 + Math.sin(angle - spread) * 1400,
		);
		ctx.lineTo(
			512 + Math.cos(angle + spread) * 1400,
			720 + Math.sin(angle + spread) * 1400,
		);
		ctx.fill();
	}
	const dark = "#15161b";
	type(pen, "lifetime", 30, 306, {
		size: 330,
		weight: 700,
		tracking: -0.07,
		color: dark,
		finish: "ink",
		maxWidth: 968,
	});
	reelMark(pen, 930, 560, 46, dark, "ink");
	type(pen, BRAND, 46, 596, { size: 42, color: dark, finish: "ink" });
}

const FRONTS: Record<CinemaCardLevelId, (pen: Pen) => void> = {
	ticket: drawTicket,
	member: drawMember,
	premium: drawPremium,
	deluxe: drawDeluxe,
	black: drawBlack,
	lifetime: drawLifetime,
};

const BACKS: Record<
	CinemaCardLevelId,
	{ ground: string; ink: string; muted: string; finish: Finish; type: Finish }
> = {
	ticket: {
		ground: "#f3e5c3",
		ink: "#3b2d14",
		muted: "#7a6538",
		finish: "matte",
		type: "matte",
	},
	member: {
		ground: "#ece9e1",
		ink: "#17181a",
		muted: "#62625e",
		finish: "satin",
		type: "satin",
	},
	premium: {
		ground: "#e4002b",
		ink: "#ffffff",
		muted: "#ffd9e0",
		finish: "gloss",
		type: "gloss",
	},
	deluxe: {
		ground: "#5b1fa6",
		ink: "#ffd27a",
		muted: "#dcc4ff",
		finish: "gloss",
		type: "gloss",
	},
	black: {
		ground: "#101012",
		ink: "#e9cb84",
		muted: "#b79a5c",
		finish: "matte",
		type: "foil",
	},
	lifetime: {
		ground: "#dfe3ee",
		ink: "#15161b",
		muted: "#2a2d38",
		finish: "metal",
		type: "ink",
	},
};

function formatReached(iso: string): string {
	return new Intl.DateTimeFormat("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
		timeZone: "UTC",
	}).format(new Date(iso));
}

/** Holder, films seen, and the date each level was reached. */
function drawBack(pen: Pen, id: CinemaCardLevelId, back: ArtworkBack): void {
	const { ctx, ink } = pen;
	const look = BACKS[id];
	const { card, handle } = back;
	if (id === "ticket") {
		flood(pen, look.ground, look.finish);
	} else {
		flood(pen, look.ground, look.finish);
		ctx.fillStyle = ink(id === "black" ? "#2b2a2c" : "#0b0b0c", "gloss");
		// Seen from behind, Deluxe's clipped corner is top left: the stripe clears it.
		ctx.fillRect(0, id === "deluxe" ? 116 : 62, CARD_WIDTH, 104);
	}
	const top = id === "ticket" ? 150 : id === "deluxe" ? 326 : 300;
	type(pen, formatFilms(card.films), 48, top, {
		size: 104,
		tracking: -0.045,
		color: look.ink,
		finish: look.type,
		maxWidth: 900,
	});
	if (handle) {
		type(pen, `@${handle}`, 50, top + 58, {
			size: 42,
			weight: 500,
			color: look.muted,
			finish: look.type,
			maxWidth: 900,
		});
	}
	const reached = card.levels.filter((level) => level.reachedAt);
	for (const [index, level] of reached.entries()) {
		const x = 50 + (index % 3) * 320;
		const y = 470 + Math.floor(index / 3) * 104;
		type(pen, CINEMA_CARD_MATERIALS[level.id].name, x, y, {
			size: 36,
			color: look.ink,
			finish: look.type,
		});
		type(pen, formatReached(level.reachedAt as string), x, y + 38, {
			size: 30,
			weight: 500,
			color: look.muted,
			finish: look.type,
		});
	}
}

/** Fine printed dots. Sized in whole pixels, so the grain never turns into a moiré. */
function printGrain(ctx: CanvasRenderingContext2D): void {
	const dot = Math.max(1, Math.round((ctx.canvas.width / CARD_WIDTH) * 1.6));
	const tile = document.createElement("canvas");
	tile.width = dot * 2;
	tile.height = dot * 2;
	const dots = tile.getContext("2d");
	if (!dots) return;
	dots.fillStyle = "rgb(0 0 0 / 0.09)";
	dots.fillRect(0, 0, dot, dot);
	dots.fillStyle = "rgb(255 255 255 / 0.09)";
	dots.fillRect(dot, dot, dot, dot);
	const pattern = ctx.createPattern(tile, "repeat");
	if (!pattern) return;
	ctx.save();
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.fillStyle = pattern;
	ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
	ctx.restore();
}

/** The app font under the name next/font gave it, loaded and ready to draw. */
export async function loadArtworkFont(): Promise<string> {
	const family =
		getComputedStyle(document.documentElement)
			.getPropertyValue("--font-allo")
			.trim() || "sans-serif";
	await Promise.all(
		[500, 600, 700].map((weight) =>
			document.fonts.load(`${weight} 48px ${family}`),
		),
	).catch(() => undefined);
	return family;
}

/** Draws one face to fill `canvas`, whatever its size. */
export function drawCardFace(
	canvas: HTMLCanvasElement,
	options: {
		id: CinemaCardLevelId;
		family: string;
		pass?: ArtworkPass;
		/** Draws the back instead of the front. */
		back?: ArtworkBack;
		/** Cuts the drawing to the card's outline; the 3D shape does that itself. */
		cut?: boolean;
	},
): void {
	const ctx = canvas.getContext("2d");
	if (!ctx) return;
	const { id, family, pass = "print", back, cut = false } = options;
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.clearRect(0, 0, canvas.width, canvas.height);
	ctx.setTransform(
		canvas.width / CARD_WIDTH,
		0,
		0,
		canvas.height / CARD_HEIGHT,
		0,
		0,
	);
	ctx.save();
	if (cut) {
		// Seen from behind, the outline is mirrored.
		if (back) {
			ctx.translate(CARD_WIDTH, 0);
			ctx.scale(-1, 1);
		}
		ctx.beginPath();
		traceCardOutline(id, ctx);
		ctx.closePath();
		ctx.clip();
		if (back) {
			ctx.translate(CARD_WIDTH, 0);
			ctx.scale(-1, 1);
		}
	}
	const pen = makePen(ctx, pass, family);
	if (back) drawBack(pen, id, back);
	else FRONTS[id](pen);
	// Bare metal has no printed grain.
	if (pass === "print" && id !== "lifetime") printGrain(ctx);
	ctx.restore();
}
