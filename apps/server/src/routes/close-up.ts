import { Elysia, t } from "elysia";

import { type CloseUpMedium, compareGuess } from "../lib/close-up/clues";
import {
	type CloseUpPuzzle,
	puzzleForDate,
	puzzleForStill,
	stillSourceUrl,
} from "../lib/close-up/puzzles";
import {
	addEntry,
	FULL_VIEW,
	hasGuessed,
	type Round,
	type RoundEntry,
	roundStatus,
	viewRect,
} from "../lib/close-up/round";
import { closeUpRoundStore } from "../lib/close-up/round-store";
import { loadTitleFacts } from "../lib/close-up/title-facts";
import { hit } from "../lib/rate-limit";
import { waitlistClientIp } from "../lib/waitlist-input";

const TITLE_PATH: Record<CloseUpMedium, string> = {
	movie: "/movies",
	tv: "/tv",
	game: "/games",
};

const NO_PUZZLE = { code: "NO_PUZZLE", message: "There is no Close-up today." };
const UNAVAILABLE = {
	code: "UNAVAILABLE",
	message: "Close-up isn't available right now. Try again in a few minutes.",
};
const TITLE_UNAVAILABLE = {
	code: "TITLE_UNAVAILABLE",
	message: "We couldn't check that title. You still have this try.",
};
const ROUND_OVER = { code: "ROUND_OVER", message: "This round is over." };
const ALREADY_GUESSED = {
	code: "ALREADY_GUESSED",
	message: "You already guessed that one.",
};
const STILL_CHECKING = {
	code: "STILL_CHECKING",
	message: "Still checking your last guess.",
};
const SLOW_DOWN = {
	code: "SLOW_DOWN",
	message: "Too many guesses. Wait a minute.",
};

/** Everything the page may know. The answer appears only once the round is over. */
function roundView(puzzle: CloseUpPuzzle, round: Round) {
	const status = roundStatus(round);
	const seen = puzzle.widths
		.slice(0, round.entries.length + 1)
		.map((size, i) => ({
			rect: viewRect(puzzle.focus, size),
			description: puzzle.descriptions[i] ?? "",
		}));
	const isOver = status !== "playing";
	return {
		number: puzzle.number,
		medium: puzzle.medium,
		status,
		stillUrl: `/api/close-up/still/${puzzle.stillKey}`,
		entries: round.entries,
		views: isOver
			? [
					...seen,
					{
						rect: FULL_VIEW,
						description: `The full still from ${puzzle.title}`,
					},
				]
			: seen,
		answer: isOver
			? {
					id: puzzle.titleId,
					title: puzzle.title,
					year: puzzle.year,
					platforms: puzzle.platforms,
					href: `${TITLE_PATH[puzzle.medium]}/${puzzle.titleId}`,
				}
			: null,
	};
}

const STILL_FETCH_MS = 15_000;

type EntryResult =
	| { entry: RoundEntry }
	| { refusal: typeof TITLE_UNAVAILABLE | typeof ALREADY_GUESSED };

type GuessOutcome =
	| { round: Round }
	| {
			refusal:
				| typeof TITLE_UNAVAILABLE
				| typeof ALREADY_GUESSED
				| typeof ROUND_OVER;
	  };

async function buildEntry(
	puzzle: CloseUpPuzzle,
	round: Round,
	titleId: number | null,
): Promise<EntryResult> {
	if (titleId == null) return { entry: { kind: "skip" } };
	const [guessed, answer] = await Promise.all([
		loadTitleFacts(puzzle.medium, titleId),
		loadTitleFacts(puzzle.medium, puzzle.titleId),
	]);
	if (!guessed || !answer) return { refusal: TITLE_UNAVAILABLE };
	// `guessed.id` is the main game when someone picked a special edition.
	if (hasGuessed(round, guessed.id)) return { refusal: ALREADY_GUESSED };
	const correct = guessed.id === puzzle.titleId;
	return {
		entry: {
			kind: "guess",
			titleId: guessed.id,
			title: guessed.title,
			correct,
			clues: correct ? null : compareGuess(guessed, answer),
		},
	};
}

const DateField = t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });
/** `t-` is an invited tester, `g-` is anyone else. */
const PlayerField = t.String({ pattern: "^[tg]-[a-z0-9-]{8,40}$" });

export const closeUpRoute = new Elysia({
	prefix: "/api/close-up",
	tags: ["close-up"],
})
	.get(
		"/today",
		async ({ query, set, status }) => {
			set.headers["cache-control"] = "private, no-store";
			const puzzle = puzzleForDate(query.date, Date.now());
			if (!puzzle) return status(404, NO_PUZZLE);
			try {
				const store = await closeUpRoundStore();
				if (!store) return status(503, UNAVAILABLE);
				return roundView(puzzle, await store.load(query.date, query.player));
			} catch (error) {
				console.error("[close-up] load failed", error);
				return status(503, UNAVAILABLE);
			}
		},
		{ query: t.Object({ date: DateField, player: PlayerField }) },
	)
	.post(
		"/guess",
		async ({ body, request, status }) => {
			const ip = waitlistClientIp(request.headers);
			if (
				!hit(`close-up:${body.player}`, { limit: 20, windowMs: 60_000 }).ok ||
				!hit(`close-up-ip:${ip}`, { limit: 120, windowMs: 60_000 }).ok
			) {
				return status(429, SLOW_DOWN);
			}
			const { date, player, titleId } = body;
			const puzzle = puzzleForDate(date, Date.now());
			if (!puzzle) return status(404, NO_PUZZLE);
			try {
				const store = await closeUpRoundStore();
				if (!store) return status(503, UNAVAILABLE);
				const outcome = await store.exclusively<GuessOutcome>(
					date,
					player,
					async () => {
						const round = await store.load(date, player);
						if (roundStatus(round) !== "playing")
							return { refusal: ROUND_OVER };
						const result = await buildEntry(puzzle, round, titleId);
						if ("refusal" in result) return result;
						const next = addEntry(round, result.entry);
						await store.save(date, player, next);
						return { round: next };
					},
				);
				if (!outcome) return status(409, STILL_CHECKING);
				if ("round" in outcome) return roundView(puzzle, outcome.round);
				return outcome.refusal === TITLE_UNAVAILABLE
					? status(503, outcome.refusal)
					: status(409, outcome.refusal);
			} catch (error) {
				console.error("[close-up] guess failed", error);
				return status(503, UNAVAILABLE);
			}
		},
		{
			body: t.Object({
				date: DateField,
				player: PlayerField,
				/** Null is a skip. */
				titleId: t.Union([t.Integer({ minimum: 1 }), t.Null()]),
			}),
		},
	)
	.get(
		"/still/:key",
		async ({ params, status }) => {
			const puzzle = puzzleForStill(params.key, Date.now());
			if (!puzzle) return status(404, NO_PUZZLE);
			try {
				// The address comes only from our own puzzle file, never from the request.
				const upstream = await fetch(stillSourceUrl(puzzle), {
					signal: AbortSignal.timeout(STILL_FETCH_MS),
				});
				if (!upstream.ok || !upstream.body) return status(502, UNAVAILABLE);
				return new Response(upstream.body, {
					headers: {
						"Content-Type":
							upstream.headers.get("content-type") ?? "image/jpeg",
						"Cache-Control": "private, max-age=86400",
						"X-Robots-Tag": "noindex",
					},
				});
			} catch (error) {
				console.error("[close-up] still failed", error);
				return status(502, UNAVAILABLE);
			}
		},
		{ params: t.Object({ key: t.String({ maxLength: 40 }) }) },
	);
