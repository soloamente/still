import { parseBodyWithMentions } from "@/lib/content-mentions";

export type TextRange = { start: number; end: number };

export type TaggableSelection = TextRange & { text: string };

/** Past this a tag is a sentence, not a name for a film or a person. */
export const MAX_TAGGED_TEXT_LENGTH = 80;

/**
 * The part of a selection that can become a tag, without the spaces a
 * double-click picks up. `null` when tagging it would break the stored text.
 */
export function taggableSelection(
	body: string,
	start: number,
	end: number,
): TaggableSelection | null {
	const selected = body.slice(start, end);
	const text = selected.trim();
	if (!text || text.length > MAX_TAGGED_TEXT_LENGTH) return null;
	// Brackets and line breaks can't sit inside a stored tag.
	if (/[[\]\r\n]/.test(text)) return null;
	// Undoing a pasted-link swap selects the link: an address is no name.
	if (text.includes("://")) return null;
	const from = start + selected.indexOf(text);
	const range = { start: from, end: from + text.length };

	let offset = 0;
	for (const part of parseBodyWithMentions(body)) {
		const length =
			part.type === "text"
				? part.value.length
				: `#[${part.label}](${part.href})`.length;
		const partEnd = offset + length;
		if (part.type !== "text" && range.start < partEnd && range.end > offset) {
			return null;
		}
		offset = partEnd;
	}
	return { ...range, text };
}

/** Whether a swap stays inside the field's limit, so it can't cut the text. */
export function fitsAfterReplace(
	body: string,
	range: TextRange,
	text: string,
	maxLength: number | undefined,
): boolean {
	if (maxLength == null) return true;
	return body.length - (range.end - range.start) + text.length <= maxLength;
}

/** Where a paste landed, or `null` when the field changed or cut it short. */
export function pastedRange(
	body: string,
	caret: number,
	clipboardText: string,
): TextRange | null {
	// Text fields store line breaks as a single `\n`.
	const text = clipboardText.replace(/\r\n?/g, "\n");
	const start = caret - text.length;
	if (!text || start < 0 || body.slice(start, caret) !== text) return null;
	return { start, end: caret };
}

/**
 * Replaces a range the way typing would, so the field's own undo (Ctrl+Z)
 * takes it back in one step. React hears it as a normal change.
 */
export function replaceFieldRange(
	field: HTMLTextAreaElement | HTMLInputElement,
	range: TextRange,
	text: string,
): void {
	const expected =
		field.value.slice(0, range.start) + text + field.value.slice(range.end);
	field.focus({ preventScroll: true });
	field.setSelectionRange(range.start, range.end);
	// Deprecated, but still the only edit that joins the browser's undo history.
	document.execCommand("insertText", false, text);
	if (field.value === expected) return;

	const prototype =
		field instanceof HTMLTextAreaElement
			? HTMLTextAreaElement.prototype
			: HTMLInputElement.prototype;
	Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(
		field,
		expected,
	);
	const caret = range.start + text.length;
	field.setSelectionRange(caret, caret);
	field.dispatchEvent(new Event("input", { bubbles: true }));
}
