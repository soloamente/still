/** Two letters keep the first keystroke from guessing at random. */
const MIN_COMPLETION_INPUT_LENGTH = 2;

/** One folded unit per UTF-16 unit, so an offset in one string fits the other. */
function foldedUnits(text: string): string[] {
	return text.split("").map((unit) => {
		const base = unit.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
		return base.toLowerCase();
	});
}

/**
 * What is left to type of the first name that starts with the input. What was
 * typed is never rewritten: "amel" gets "ie" from "Amélie". A name left over
 * from an older search only counts while it still fits the current text.
 */
export function searchCompletionSuffix(
	input: string,
	names: readonly string[],
): string {
	if (input.trim().length < MIN_COMPLETION_INPUT_LENGTH) return "";
	if (input !== input.trimStart()) return "";
	const typed = foldedUnits(input);
	const matches = names.filter((name) => {
		if (name.length < input.length) return false;
		const candidate = foldedUnits(name);
		return typed.every((unit, index) => unit === candidate[index]);
	});
	// "Dune" is finished, even with "Dune: Part Two" in the list.
	if (matches.some((name) => name.length === input.length)) return "";
	return matches[0]?.slice(input.length) ?? "";
}

export type CompletionKeyInput = {
	key: string;
	hasModifier: boolean;
	isComposing: boolean;
	caretAtEnd: boolean;
};

/** Tab, or the right arrow from the end of the text. Never Enter. */
export function acceptsSearchCompletion(event: CompletionKeyInput): boolean {
	if (event.isComposing || event.hasModifier || !event.caretAtEnd) return false;
	return event.key === "Tab" || event.key === "ArrowRight";
}
