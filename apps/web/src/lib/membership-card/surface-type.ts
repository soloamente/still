/** One line of type on the card. Lengths are CSS px from the card's top left. */
export interface SurfaceTypeLine {
	text: string;
	x: number;
	/** Top of the line box. */
	y: number;
	lineHeight: number;
	/** Where the line has to end, with an ellipsis if it doesn't fit. */
	maxWidth: number;
	font: string;
	letterSpacing: string;
}

const ELLIPSIS = "…";

/** Words that share a top edge are one line; past `maxLines` the rest is cut. */
export function groupWordsIntoLines<Word extends { text: string; top: number }>(
	words: readonly Word[],
	maxLines: number,
): { first: Word; text: string }[] {
	const lines: { first: Word; text: string }[] = [];
	for (const word of words) {
		const line = lines.at(-1);
		if (line && Math.abs(line.first.top - word.top) < 2) {
			lines[lines.length - 1] = {
				...line,
				text: `${line.text} ${word.text}`,
			};
		} else {
			lines.push({ first: word, text: word.text });
		}
	}
	if (lines.length <= maxLines) return lines;
	return lines
		.slice(0, maxLines)
		.map((line, index) =>
			index === maxLines - 1
				? { ...line, text: `${line.text}${ELLIPSIS}` }
				: line,
		);
}

/**
 * Reads the type off the card's own markup: every `[data-foil]` element, whose
 * children are words. Offsets ignore transforms, so a tilted or turned card
 * reads the same as a flat one.
 */
export function readSurfaceType(face: HTMLElement): SurfaceTypeLine[] {
	return [...face.querySelectorAll<HTMLElement>("[data-foil]")].flatMap(
		(block) => {
			const style = getComputedStyle(block);
			const words = [...block.children].map((child) => {
				const word = child as HTMLElement;
				return {
					text: word.textContent ?? "",
					top: word.offsetTop,
					left: word.offsetLeft,
					height: word.offsetHeight,
				};
			});
			const end = block.offsetLeft + block.offsetWidth;
			return groupWordsIntoLines(
				words,
				Number(block.dataset.foil) || Number.POSITIVE_INFINITY,
			).map(({ first, text }) => ({
				text,
				x: first.left,
				y: first.top,
				lineHeight: first.height,
				// A pixel of slack: offsets are whole numbers.
				maxWidth: end - first.left + 1,
				font: `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`,
				letterSpacing: style.letterSpacing,
			}));
		},
	);
}

function fitText(
	context: CanvasRenderingContext2D,
	text: string,
	maxWidth: number,
): string {
	if (context.measureText(text).width <= maxWidth) return text;
	const letters = [...text.replace(ELLIPSIS, "")];
	while (letters.length > 1) {
		letters.pop();
		const shorter = `${letters.join("").trimEnd()}${ELLIPSIS}`;
		if (context.measureText(shorter).width <= maxWidth) return shorter;
	}
	return ELLIPSIS;
}

/**
 * The type as a texture for the foil: red is how much ink there is, green how far
 * down the line it sits (times the ink), so each line reflects its own horizon.
 */
export function drawSurfaceType(
	lines: readonly SurfaceTypeLine[],
	size: { width: number; height: number; dpr: number },
): HTMLCanvasElement {
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(size.width * size.dpr);
	canvas.height = Math.round(size.height * size.dpr);
	const context = canvas.getContext("2d", { alpha: false });
	if (!context) return canvas;
	context.fillStyle = "#000";
	context.fillRect(0, 0, canvas.width, canvas.height);
	context.scale(size.dpr, size.dpr);
	for (const line of lines) {
		context.font = line.font;
		context.letterSpacing =
			line.letterSpacing === "normal" ? "0px" : line.letterSpacing;
		const text = fitText(context, line.text, line.maxWidth);
		const box = context.measureText(text);
		const ascent = box.fontBoundingBoxAscent;
		const descent = box.fontBoundingBoxDescent;
		const baseline = line.y + (line.lineHeight - ascent - descent) / 2 + ascent;
		const shade = context.createLinearGradient(
			0,
			line.y,
			0,
			line.y + line.lineHeight,
		);
		shade.addColorStop(0, "#f00");
		shade.addColorStop(1, "#ff0");
		context.fillStyle = shade;
		context.fillText(text, line.x, baseline);
	}
	return canvas;
}
