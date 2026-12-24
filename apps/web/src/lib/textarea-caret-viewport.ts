/** Style keys mirrored from the textarea so caret measurement matches rendered lines. */
const TEXTAREA_MIRROR_PROPERTIES = [
	"direction",
	"boxSizing",
	"width",
	"height",
	"overflowX",
	"overflowY",
	"borderTopWidth",
	"borderRightWidth",
	"borderBottomWidth",
	"borderLeftWidth",
	"borderStyle",
	"paddingTop",
	"paddingRight",
	"paddingBottom",
	"paddingLeft",
	"fontStyle",
	"fontVariant",
	"fontWeight",
	"fontStretch",
	"fontSize",
	"lineHeight",
	"fontFamily",
	"textAlign",
	"textTransform",
	"textIndent",
	"letterSpacing",
	"wordSpacing",
	"tabSize",
] as const;

export type TextareaCaretViewportAnchor = {
	x: number;
	y: number;
	height: number;
};

/**
 * Viewport coordinates of caret positions inside a `<textarea>`, in ascending
 * order. One hidden copy of the field serves them all: each copy costs a layout.
 */
function measureCaretPositions(
	textarea: HTMLTextAreaElement,
	positions: readonly number[],
): TextareaCaretViewportAnchor[] {
	const doc = textarea.ownerDocument;
	const win = doc.defaultView;
	if (!win) return positions.map(() => ({ x: 0, y: 0, height: 16 }));

	const mirror = doc.createElement("div");
	const computed = win.getComputedStyle(textarea);

	mirror.setAttribute("aria-hidden", "true");
	mirror.style.position = "absolute";
	mirror.style.visibility = "hidden";
	mirror.style.whiteSpace = "pre-wrap";
	mirror.style.wordWrap = "break-word";
	mirror.style.overflow = "hidden";
	mirror.style.top = "0";
	mirror.style.left = "-9999px";

	for (const prop of TEXTAREA_MIRROR_PROPERTIES) {
		mirror.style[prop] = computed[prop];
	}

	mirror.style.width = `${textarea.offsetWidth}px`;

	const value = textarea.value;
	let written = 0;
	const markers = positions.map((position) => {
		// Empty, so it can't add a line break or grow with the text that follows.
		const marker = doc.createElement("span");
		mirror.append(value.slice(written, position), marker);
		written = position;
		return marker;
	});
	mirror.append(value.slice(written) || "\u200b");
	doc.body.appendChild(mirror);

	const borderTop = Number.parseFloat(computed.borderTopWidth) || 0;
	const borderLeft = Number.parseFloat(computed.borderLeftWidth) || 0;
	const lineHeight = Number.parseFloat(computed.lineHeight);
	const field = textarea.getBoundingClientRect();
	const anchors = markers.map((marker) => ({
		x: field.left + marker.offsetLeft + borderLeft - textarea.scrollLeft,
		y: field.top + marker.offsetTop + borderTop - textarea.scrollTop,
		height: lineHeight || marker.offsetHeight || 16,
	}));

	doc.body.removeChild(mirror);
	return anchors;
}

/**
 * Viewport coordinates of a caret position inside a `<textarea>`, for popovers
 * anchored to it (accounts for scroll + padding).
 */
export function measureTextareaCaretViewportAnchor(
	textarea: HTMLTextAreaElement,
	position: number,
): TextareaCaretViewportAnchor {
	const [anchor] = measureCaretPositions(textarea, [position]);
	return anchor ?? { x: 0, y: 0, height: 16 };
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(Math.max(value, min), max);
}

/**
 * A box from the first to the last selected line, so a popover above or below it
 * never covers the selection. Lines scrolled out of the field don't count.
 */
export function measureSelectionViewportAnchor(
	textarea: HTMLTextAreaElement,
	range: { start: number; end: number },
	{
		wholeField = false,
		align = "center",
	}: { wholeField?: boolean; align?: "start" | "center" } = {},
): TextareaCaretViewportAnchor {
	const field = textarea.getBoundingClientRect();
	if (wholeField) {
		return {
			x: field.left + field.width / 2,
			y: field.top,
			height: field.height,
		};
	}
	const [first, last] = measureCaretPositions(textarea, [
		range.start,
		range.end,
	]) as [TextareaCaretViewportAnchor, TextareaCaretViewportAnchor];
	const top = clamp(first.y, field.top, field.bottom);
	const bottom = clamp(last.y + last.height, top, field.bottom);
	const oneLine = Math.abs(first.y - last.y) < 1;
	const startX = oneLine ? first.x : field.left;
	const centerX = oneLine
		? (first.x + last.x) / 2
		: field.left + field.width / 2;
	return {
		x: align === "start" ? startX : centerX,
		y: top,
		height: bottom - top,
	};
}
