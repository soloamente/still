/** Client half of the Close-up trial. Types mirror `apps/server/src/routes/close-up.ts`. */

export const MAX_TRIES = 5;

export type CloseUpMedium = "movie" | "tv" | "game";

export type SharedClue =
	| { kind: "unknown" }
	| { kind: "none" }
	| { kind: "shared"; names: string[] };

export type CloseUpClues = {
	year: "unknown" | "same" | "earlier" | "later";
	genres: SharedClue;
	people: SharedClue;
};

export type CloseUpEntry =
	| { kind: "skip" }
	| {
			kind: "guess";
			titleId: number;
			title: string;
			correct: boolean;
			clues: CloseUpClues | null;
	  };

export type CloseUpView = {
	rect: { x: number; y: number; size: number };
	description: string;
};

export type CloseUpAnswer = {
	id: number;
	title: string;
	year: number | null;
	platforms: string[];
	href: string;
};

export type CloseUpStatus = "playing" | "won" | "lost";

export type CloseUpRound = {
	number: number;
	medium: CloseUpMedium;
	status: CloseUpStatus;
	stillUrl: string;
	entries: CloseUpEntry[];
	views: CloseUpView[];
	answer: CloseUpAnswer | null;
};

export const MEDIUM_LABEL: Record<CloseUpMedium, string> = {
	movie: "Film",
	tv: "Show",
	game: "Game",
};

/** `YYYY-MM-DD` on the player's own calendar. */
export function localDate(now: Date): string {
	const month = String(now.getMonth() + 1).padStart(2, "0");
	const day = String(now.getDate()).padStart(2, "0");
	return `${now.getFullYear()}-${month}-${day}`;
}

const YEAR_TEXT: Record<CloseUpClues["year"], string> = {
	unknown: "Unknown",
	same: "Same year",
	earlier: "The answer is older",
	later: "The answer is newer",
};

function sharedText(clue: SharedClue, none: string): string {
	if (clue.kind === "unknown") return "Unknown";
	if (clue.kind === "none") return none;
	const list = new Intl.ListFormat("en", { type: "conjunction" });
	return `Shares ${list.format(clue.names)}`;
}

export function clueLines(
	clues: CloseUpClues,
	medium: CloseUpMedium,
): { label: string; text: string }[] {
	const isGame = medium === "game";
	return [
		{ label: "Year", text: YEAR_TEXT[clues.year] },
		{ label: "Genre", text: sharedText(clues.genres, "No shared genre") },
		{
			label: isGame ? "Made by" : "People",
			text: sharedText(
				clues.people,
				isGame ? "Different makers" : "No one in common",
			),
		},
	];
}

export function resultLine(status: CloseUpStatus, tries: number): string {
	if (status !== "won") return "The answer was";
	return tries === 1 ? "Got it on the first try" : `Got it in ${tries}`;
}

export function shareText(input: {
	number: number;
	status: CloseUpStatus;
	entries: readonly CloseUpEntry[];
	url: string;
}): string {
	const score = input.status === "won" ? input.entries.length : "X";
	const dots = input.entries
		.map((entry) => (entry.kind === "guess" && entry.correct ? "●" : "○"))
		.join("");
	return `Sense Close-up ${input.number} · ${score}/${MAX_TRIES}\n${dots}\n${input.url}`;
}

const PLAYER_KEY = "still:close-up-player:v1";
const PLAYER_PATTERN = /^[tg]-[a-z0-9-]{8,40}$/;

/**
 * An invited tester's code arrives as `?p=`. It is remembered, then removed from
 * the address bar so a copied link does not carry it. Others get a random id.
 */
export function closeUpPlayer(): string {
	const url = new URL(window.location.href);
	const invited = url.searchParams.get("p");
	if (invited !== null) {
		url.searchParams.delete("p");
		window.history.replaceState(window.history.state, "", url);
	}
	const valid = (value: string | null): value is string =>
		value !== null && PLAYER_PATTERN.test(value);
	try {
		const saved = window.localStorage.getItem(PLAYER_KEY);
		const player = valid(invited)
			? invited
			: valid(saved)
				? saved
				: `g-${crypto.randomUUID()}`;
		window.localStorage.setItem(PLAYER_KEY, player);
		return player;
	} catch {
		// Storage is blocked: the round works, but a reload starts again.
		return valid(invited) ? invited : `g-${crypto.randomUUID()}`;
	}
}

export type CloseUpResult =
	| { ok: true; round: CloseUpRound }
	| { ok: false; code: string; message: string };

const FAILED: CloseUpResult = {
	ok: false,
	code: "FAILED",
	message: "We couldn't reach Sense. Check your connection and try again.",
};

async function request(
	path: string,
	init?: RequestInit,
): Promise<CloseUpResult> {
	try {
		const { stillApiOrigin } = await import("@/lib/still-api-origin");
		const response = await fetch(new URL(path, stillApiOrigin()), {
			...init,
			credentials: "include",
		});
		const body = (await response.json()) as unknown;
		if (response.ok) return { ok: true, round: body as CloseUpRound };
		const problem = body as { code?: string; message?: string };
		return problem.message
			? {
					ok: false,
					code: problem.code ?? "FAILED",
					message: problem.message,
				}
			: FAILED;
	} catch {
		return FAILED;
	}
}

export function fetchCloseUpRound(
	date: string,
	player: string,
): Promise<CloseUpResult> {
	const query = new URLSearchParams({ date, player });
	return request(`/api/close-up/today?${query}`);
}

export function sendCloseUpGuess(input: {
	date: string;
	player: string;
	titleId: number | null;
}): Promise<CloseUpResult> {
	return request("/api/close-up/guess", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(input),
	});
}
