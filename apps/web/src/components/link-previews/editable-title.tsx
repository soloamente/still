"use client";

import {
	type ClipboardEvent,
	type CSSProperties,
	type KeyboardEvent,
	useLayoutEffect,
	useRef,
} from "react";

type EditableTitleProps = {
	value: string;
	style: CSSProperties;
	onChange: (value: string) => void;
};

/** Read the text, with `<br>` as `\n` and the trailing keep-alive `<br>` dropped. */
function readValue(el: HTMLElement): string {
	let text = "";
	el.childNodes.forEach((node) => {
		if (node.nodeName === "BR") text += "\n";
		else text += node.textContent ?? "";
	});
	if (el.lastChild?.nodeName === "BR" && text.endsWith("\n")) {
		text = text.slice(0, -1);
	}
	return text.replace(/ /g, " ");
}

/** Render `value`, keeping one `<br>` at the end when it ends with a line break. */
function writeValue(el: HTMLElement, value: string): void {
	el.textContent = value;
	if (value.endsWith("\n")) el.appendChild(document.createElement("br"));
}

function placeCaretAtEnd(el: HTMLElement): void {
	const range = document.createRange();
	range.selectNodeContents(el);
	range.collapse(false);
	const selection = window.getSelection();
	selection?.removeAllRanges();
	selection?.addRange(range);
}

function insertText(text: string): void {
	const selection = window.getSelection();
	if (!selection?.rangeCount) return;
	const range = selection.getRangeAt(0);
	range.deleteContents();
	const node = document.createTextNode(text);
	range.insertNode(node);
	range.setStartAfter(node);
	range.collapse(true);
	selection.removeAllRanges();
	selection.addRange(range);
}

/** The template's title slot, editable in place with the exact title style. */
export function EditableTitle({ value, style, onChange }: EditableTitleProps) {
	const ref = useRef<HTMLDivElement>(null);
	const lastValue = useRef<string | null>(null);

	useLayoutEffect(() => {
		const el = ref.current;
		if (!el || lastValue.current === value) return;
		const hadFocus = document.activeElement === el;
		writeValue(el, value);
		lastValue.current = value;
		if (hadFocus) placeCaretAtEnd(el);
	}, [value]);

	const emit = () => {
		const el = ref.current;
		if (!el) return;
		const next = readValue(el);
		if (!next.endsWith("\n") && el.lastChild?.nodeName === "BR") {
			el.lastChild.remove();
		}
		if (next.endsWith("\n") && el.lastChild?.nodeName !== "BR") {
			el.appendChild(document.createElement("br"));
		}
		lastValue.current = next;
		onChange(next);
	};

	const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (event.key !== "Enter") return;
		event.preventDefault();
		insertText("\n");
		emit();
	};

	const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
		event.preventDefault();
		const text = event.clipboardData
			.getData("text/plain")
			.replace(/\r\n?/g, "\n")
			.replace(/ /g, " ");
		insertText(text);
		emit();
	};

	return (
		// biome-ignore lint/a11y/useSemanticElements: the frame's own title element is edited in place, so it matches the capture exactly
		<div
			ref={ref}
			className="lp-editable-title"
			data-og-title=""
			contentEditable="plaintext-only"
			suppressContentEditableWarning
			role="textbox"
			aria-label="Title"
			aria-multiline="true"
			tabIndex={0}
			spellCheck={false}
			style={{ ...style, position: "relative", zIndex: 2, cursor: "text" }}
			onInput={emit}
			onKeyDown={handleKeyDown}
			onPaste={handlePaste}
			onDrop={(event) => event.preventDefault()}
		/>
	);
}
