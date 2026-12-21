export type CloseUpMedium = "movie" | "tv" | "game";

export type NamedFact = { id: string; name: string };

/** What a clue can be based on. `null` means the catalogue did not say. */
export type TitleFacts = {
	id: number;
	title: string;
	year: number | null;
	genres: NamedFact[] | null;
	/** Director, creator and top cast; developer and publisher for games. */
	people: NamedFact[] | null;
};

export type SharedClue =
	| { kind: "unknown" }
	| { kind: "none" }
	| { kind: "shared"; names: string[] };

/** `earlier` means the answer came out before the guess. */
export type YearClue = "unknown" | "same" | "earlier" | "later";

export type Clues = { year: YearClue; genres: SharedClue; people: SharedClue };

function compareYear(guess: number | null, answer: number | null): YearClue {
	if (guess == null || answer == null) return "unknown";
	if (guess === answer) return "same";
	return answer < guess ? "earlier" : "later";
}

function compareFacts(
	guess: NamedFact[] | null,
	answer: NamedFact[] | null,
): SharedClue {
	if (!guess?.length || !answer?.length) return { kind: "unknown" };
	const guessIds = new Set(guess.map((fact) => fact.id));
	const names = answer
		.filter((fact) => guessIds.has(fact.id))
		.map((fact) => fact.name);
	return names.length > 0 ? { kind: "shared", names } : { kind: "none" };
}

export function compareGuess(guess: TitleFacts, answer: TitleFacts): Clues {
	return {
		year: compareYear(guess.year, answer.year),
		genres: compareFacts(guess.genres, answer.genres),
		people: compareFacts(guess.people, answer.people),
	};
}
