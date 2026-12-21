"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
	type CloseUpRound,
	closeUpPlayer,
	clueLines,
	fetchCloseUpRound,
	localDate,
	MAX_TRIES,
	MEDIUM_LABEL,
	sendCloseUpGuess,
} from "@/lib/close-up";

import { CloseUpGuessField } from "./close-up-guess-field";
import { CloseUpGuesses } from "./close-up-guesses";
import { CloseUpResult } from "./close-up-result";
import { CloseUpStill } from "./close-up-still";

const RELOAD_CODES = new Set([
	"ROUND_OVER",
	"ALREADY_GUESSED",
	"STILL_CHECKING",
]);

type Session = { date: string; player: string };

/** What a screen reader hears after a try. */
function announce(round: CloseUpRound): string {
	const last = round.entries.at(-1);
	if (!last || round.status !== "playing") return "";
	const picture = round.views.at(-1)?.description ?? "";
	const left = MAX_TRIES - round.entries.length;
	const tries = `${left} ${left === 1 ? "try" : "tries"} left.`;
	if (last.kind === "skip" || !last.clues)
		return `Skipped. ${tries} ${picture}`;
	const clues = clueLines(last.clues, round.medium)
		.map((line) => `${line.label}: ${line.text}.`)
		.join(" ");
	return `Not ${last.title}. ${clues} ${tries} ${picture}`;
}

export function CloseUpGame() {
	// The date is fixed on load, so a round open at midnight can be finished.
	const sessionRef = useRef<Session | null>(null);
	const [round, setRound] = useState<CloseUpRound | null>(null);
	const [problem, setProblem] = useState<string | null>(null);
	const sendingRef = useRef(false);
	const [busy, setBusy] = useState(false);
	const [endedNow, setEndedNow] = useState(false);

	const load = useCallback(async () => {
		sessionRef.current ??= {
			date: localDate(new Date()),
			player: closeUpPlayer(),
		};
		const { date, player } = sessionRef.current;
		setProblem(null);
		const result = await fetchCloseUpRound(date, player);
		if (result.ok) setRound(result.round);
		else setProblem(result.message);
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	async function guess(titleId: number | null): Promise<boolean> {
		if (!sessionRef.current || sendingRef.current) return false;
		sendingRef.current = true;
		setBusy(true);
		setProblem(null);
		const result = await sendCloseUpGuess({ ...sessionRef.current, titleId });
		sendingRef.current = false;
		setBusy(false);
		if (!result.ok) {
			// The server may know of a try this page missed: show where it stands.
			if (result.code && RELOAD_CODES.has(result.code)) await load();
			if (result.code !== "ROUND_OVER") setProblem(result.message);
			return false;
		}
		setRound(result.round);
		if (result.round.status !== "playing") setEndedNow(true);
		return true;
	}

	if (!round) {
		return (
			<div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-2xl bg-background">
				<p role="status" className="px-6 text-center text-muted-foreground">
					{problem ?? "Loading today's Close-up"}
				</p>
				{problem ? (
					<button
						type="button"
						onClick={() => void load()}
						className="min-h-11 rounded-full bg-card px-5 font-medium text-sm"
					>
						Try again
					</button>
				) : null}
			</div>
		);
	}

	const view = round.views.at(-1);
	return (
		<div className="flex flex-col gap-5">
			<p className="flex items-center justify-between text-muted-foreground text-sm">
				<span>
					No. {round.number} · {MEDIUM_LABEL[round.medium]}
				</span>
				{round.status === "playing" ? (
					<span className="tabular-nums">
						Try {round.entries.length + 1} of {MAX_TRIES}
					</span>
				) : null}
			</p>
			{view ? <CloseUpStill src={round.stillUrl} view={view} /> : null}
			<p role="status" className="sr-only">
				{announce(round)}
			</p>
			{problem ? (
				<p role="alert" className="text-destructive text-sm">
					{problem}
				</p>
			) : null}
			{round.answer ? (
				<CloseUpResult
					round={round}
					answer={round.answer}
					focusOnMount={endedNow}
				/>
			) : (
				<CloseUpGuessField medium={round.medium} busy={busy} onGuess={guess} />
			)}
			<CloseUpGuesses entries={round.entries} medium={round.medium} />
		</div>
	);
}
