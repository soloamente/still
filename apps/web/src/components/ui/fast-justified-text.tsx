"use client";

import { breakLines, getLineText, type Prepared, prepare } from "fast-justify";
import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";

interface JustifiedLine {
	key: string;
	text: string;
	style: CSSProperties;
}

interface FastJustifiedTextProps {
	text: string;
	className?: string;
}

/** Canvas font shorthand from the element's computed style (Firefox leaves `font` empty). */
function canvasFontFor(element: HTMLElement): string {
	const style = getComputedStyle(element);
	return `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
}

/**
 * Justifies a paragraph with fast-justify: whole-paragraph line breaking,
 * per-line word and letter spacing, and a hanging opening quote — no rivers
 * like CSS `text-align: justify`. Renders plain text until the browser has
 * measured it (server render, no JS, or a measuring failure).
 */
export function FastJustifiedText({ text, className }: FastJustifiedTextProps) {
	const rootRef = useRef<HTMLSpanElement>(null);
	const [lines, setLines] = useState<JustifiedLine[] | null>(null);

	useLayoutEffect(() => {
		const root = rootRef.current;
		const context = document.createElement("canvas").getContext("2d");
		if (!root || !context) return;

		let prepared: Prepared | null = null;
		let preparedFont = "";
		let lastWidth = -1;
		let frame = 0;
		let isActive = true;

		const layout = () => {
			const width = root.clientWidth;
			const font = canvasFontFor(root);
			if (width <= 0 || (width === lastWidth && font === preparedFont)) return;
			try {
				if (!prepared || font !== preparedFont) {
					context.font = font;
					prepared = prepare(text, (word) => context.measureText(word).width);
					preparedFont = font;
				}
				const current = prepared;
				lastWidth = width;
				setLines(
					breakLines(current, width).lines.map((line) => ({
						key: `${line.start}:${line.startOffset ?? 0}`,
						text: getLineText(current, line),
						style: {
							display: "block",
							whiteSpace: "nowrap",
							wordSpacing: `${line.wordSpacing}px`,
							letterSpacing: `${line.letterSpacing}px`,
							marginLeft: `${-line.startHang}px`,
						},
					})),
				);
			} catch {
				// Unmeasurable input: keep the browser's own wrapping.
				setLines(null);
			}
		};

		// The next frame avoids a resize loop when the new lines change the height.
		const schedule = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(layout);
		};

		const observer = new ResizeObserver(schedule);
		observer.observe(root);
		// Measure once the web font is in, or widths come from the fallback face.
		document.fonts.ready.then(() => {
			if (!isActive) return;
			lastWidth = -1;
			schedule();
		});

		return () => {
			isActive = false;
			cancelAnimationFrame(frame);
			observer.disconnect();
		};
	}, [text]);

	return (
		<span
			ref={rootRef}
			className={className}
			style={{ display: "block", fontVariantLigatures: "none" }}
		>
			{lines ? (
				<>
					<span className="sr-only">{text}</span>
					<span aria-hidden className="block">
						{lines.map((line) => (
							<span key={line.key} style={line.style}>
								{line.text}
							</span>
						))}
					</span>
				</>
			) : (
				text
			)}
		</span>
	);
}
