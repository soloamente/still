"use client";

import {
	type ClipboardEvent,
	type CSSProperties,
	type KeyboardEvent,
	useLayoutEffect,
	useRef,
} from "react";

type EditableLabelProps = {
	value: string;
	style: CSSProperties;
	ariaLabel?: string;
	maxLength?: number;
	/** Called with the trimmed text; empty means "use the default". */
	onChange: (value: string) => void;
};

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

/** A one-line label edited in place with the frame's own style (Enter or Esc to finish). */
export function EditableLabel({
	value,
	style,
	ariaLabel = "Label",
	maxLength = 60,
	onChange,
}: EditableLabelProps) {
	const ref = useRef<HTMLDivElement>(null);
	const lastValue = useRef<string | null>(null);

	useLayoutEffect(() => {
		const el = ref.current;
		if (!el || lastValue.current === value) return;
		// Don't rewrite the text under the caret while it's being cleared to retype.
		if (document.activeElement === el && (el.textContent ?? "").trim() === "") {
			return;
		}
		el.textContent = value;
		lastValue.current = value;
	}, [value]);

	const read = () => (ref.current?.textContent ?? "").replace(/\s+/g, " ");

	const emit = () => {
		const text = read().slice(0, maxLength);
		lastValue.current = text.trim() || null;
		onChange(text.trim());
	};

	const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (event.key === "Enter" || event.key === "Escape") {
			event.preventDefault();
			ref.current?.blur();
		}
	};

	const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
		event.preventDefault();
		insertText(event.clipboardData.getData("text/plain").replace(/\s+/g, " "));
		emit();
	};

	const handleBlur = () => {
		const el = ref.current;
		if (el && read().trim() === "") {
			el.textContent = value;
			lastValue.current = value;
		}
	};

	return (
		// biome-ignore lint/a11y/useSemanticElements: the frame's own label element is edited in place, so it matches the capture exactly
		<div
			ref={ref}
			className="lp-editable-title"
			contentEditable="plaintext-only"
			suppressContentEditableWarning
			role="textbox"
			aria-label={ariaLabel}
			tabIndex={0}
			spellCheck={false}
			style={{ ...style, position: "relative", zIndex: 2, cursor: "text" }}
			onInput={emit}
			onKeyDown={handleKeyDown}
			onPaste={handlePaste}
			onBlur={handleBlur}
			onDrop={(event) => event.preventDefault()}
		/>
	);
}
