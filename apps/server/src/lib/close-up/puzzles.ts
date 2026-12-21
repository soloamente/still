import { addDays } from "../local-day";
import type { CloseUpMedium } from "./clues";
import { type FocusPoint, hasDateBegun, isDateSomewhere } from "./round";

type Five<T> = [T, T, T, T, T];

/** Server only. Never return a whole puzzle from a route: it holds the answer. */
export type CloseUpPuzzle = {
	number: number;
	medium: CloseUpMedium;
	titleId: number;
	title: string;
	year: number | null;
	/** Games only, for the log sheet. Empty for films and shows. */
	platforms: string[];
	/** Random name in the public still address. */
	stillKey: string;
	/** TMDb file path (`/abc.jpg`) or IGDB image id. */
	stillRef: string;
	stillWidth: number;
	focus: FocusPoint;
	/** Share of the still's width for views 1 to 5. */
	widths: Five<number>;
	descriptions: Five<string>;
};

/** Day one. Change it here when the real date is agreed. */
const DEFAULT_TRIAL_START = "2027-01-11";
const MIN_FIRST_VIEW_PIXELS = 480;

const PUZZLES: readonly CloseUpPuzzle[] = [
	{
		number: 1,
		medium: "movie",
		titleId: 120467,
		title: "The Grand Budapest Hotel",
		year: 2014,
		platforms: [],
		stillKey: "16b65cc8d2",
		stillRef: "/xHDynIimfsgj0ZOs0j5ma8v1vmM.jpg",
		stillWidth: 3840,
		focus: { x: 0.1, y: 0.5 },
		widths: [0.15, 0.25, 0.4, 0.6, 0.8],
		descriptions: [
			"A glowing white lampshade in front of red shelves.",
			"A white lamp with a brass rim, and keys hanging from red pigeonholes.",
			"A lamp, rows of keys on a red wall, and the edge of a purple sleeve.",
			"A man with a moustache, in a purple tailcoat and bow tie, beside the lamp and keys.",
			"The man in purple stands at a front desk, with a wall of keys behind him.",
		],
	},
	{
		number: 2,
		medium: "tv",
		titleId: 95396,
		title: "Severance",
		year: 2022,
		platforms: [],
		stillKey: "48df054238",
		stillRef: "/nFWN7E5n170YN8SdxekuDEv0qTE.jpg",
		stillWidth: 3840,
		focus: { x: 0.21, y: 0.3 },
		widths: [0.15, 0.25, 0.4, 0.6, 0.8],
		descriptions: [
			"A spiky plant in a metal pot, against a pale wall.",
			"The plant stands on grey filing cabinets, with the top of someone's red hair below.",
			"A woman with red hair, seen from the side, in front of the filing cabinets.",
			"The red-haired woman sits facing a blonde woman in a dark suit, who leans on the cabinets.",
			"An office with blue carpet, where a seated woman is being filmed.",
		],
	},
	{
		number: 3,
		medium: "movie",
		titleId: 496243,
		title: "Parasite",
		year: 2019,
		platforms: [],
		stillKey: "42d056eb17",
		stillRef: "/fjPhDdmJJNK68cx19X0QQuNuHNY.jpg",
		stillWidth: 2732,
		focus: { x: 0.66, y: 0.45 },
		widths: [0.18, 0.28, 0.4, 0.6, 0.8],
		descriptions: [
			"A stained tiled wall with a turquoise clothes hanger and a red pump.",
			"A grimy bathroom corner with cleaning bottles, a hanger and a mirror.",
			"Hands hold up phones beside a toilet; a mirror reflects them.",
			"Two young people crouch by a raised toilet, holding their phones up high.",
			"A cramped tiled bathroom, with two people by the toilet stretching their phones towards the ceiling.",
		],
	},
	{
		number: 4,
		medium: "game",
		titleId: 113112,
		title: "Hades",
		year: 2020,
		platforms: ["pc", "playstation", "xbox", "nintendo"],
		stillKey: "2e90c58031",
		stillRef: "sc5r7x",
		stillWidth: 1920,
		focus: { x: 0.75, y: 0.62 },
		widths: [0.25, 0.35, 0.5, 0.65, 0.8],
		descriptions: [
			"A dark stone floor edged in green, with small glowing ghosts.",
			"Pale ghosts queue along a stone floor, beside a statue on a plinth.",
			"Two lines of ghosts in a dark hall with red walls and a glowing pool.",
			"A hall with statues and red walls, where ghosts wait in line and a small figure stands at the left.",
			"A grand, dark hall seen from above, with ghosts in line, armoured statues and a pool of reaching hands.",
		],
	},
	{
		number: 5,
		medium: "movie",
		titleId: 335984,
		title: "Blade Runner 2049",
		year: 2017,
		platforms: [],
		stillKey: "c951ff67c7",
		stillRef: "/askFH4GSk2u9z3ZE5ypdKIMeqLJ.jpg",
		stillWidth: 1920,
		focus: { x: 0.78, y: 0.6 },
		widths: [0.25, 0.35, 0.5, 0.65, 0.8],
		descriptions: [
			"The back of a dusty, angular vehicle on red ground.",
			"An angular vehicle in an orange haze, with a long bridge behind it.",
			"The vehicle has one door raised, in a red desert below a ruined bridge.",
			"A person in a long coat walks away from the vehicle, into the orange haze.",
			"A lone person and a vehicle in an orange wasteland, with faint towers in the distance.",
		],
	},
];

export function closeUpPuzzles(): readonly CloseUpPuzzle[] {
	return PUZZLES;
}

/** `CLOSE_UP_TRIAL_START` in `apps/server/.env` moves day one for local testing. */
export function trialStart(): string {
	const override = process.env.CLOSE_UP_TRIAL_START?.trim() ?? "";
	return /^\d{4}-\d{2}-\d{2}$/.test(override) ? override : DEFAULT_TRIAL_START;
}

export function puzzleDate(puzzle: CloseUpPuzzle): string {
	return addDays(trialStart(), puzzle.number - 1);
}

export function puzzleForDate(date: string, now: number): CloseUpPuzzle | null {
	if (!isDateSomewhere(date, now)) return null;
	return closeUpPuzzles().find((p) => puzzleDate(p) === date) ?? null;
}

/** Only for a puzzle whose day has begun, so tomorrow's still cannot be opened early. */
export function puzzleForStill(
	stillKey: string,
	now: number,
): CloseUpPuzzle | null {
	const puzzle = closeUpPuzzles().find((p) => p.stillKey === stillKey);
	if (!puzzle || !hasDateBegun(puzzleDate(puzzle), now)) return null;
	return puzzle;
}

export function stillSourceUrl(puzzle: CloseUpPuzzle): string {
	return puzzle.medium === "game"
		? `https://images.igdb.com/igdb/image/upload/t_original/${puzzle.stillRef}.jpg`
		: `https://image.tmdb.org/t/p/original${puzzle.stillRef}`;
}

export function puzzleProblems(puzzle: CloseUpPuzzle): string[] {
	const problems: string[] = [];
	const { widths } = puzzle;
	if (widths[0] * puzzle.stillWidth < MIN_FIRST_VIEW_PIXELS) {
		problems.push("first view is under 480 pixels");
	}
	const grows = widths.every((w, i) => i === 0 || w > (widths[i - 1] ?? 1));
	if (!grows || widths[0] <= 0 || widths[4] >= 1) {
		problems.push("every view must be wider than the last");
	}
	const title = puzzle.title.toLowerCase();
	if (puzzle.descriptions.some((d) => d.toLowerCase().includes(title))) {
		problems.push("a description names the title");
	}
	return problems;
}
