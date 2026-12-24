"use client";

import { MinusGlyph18 } from "@still/ui/icons/nucleo-ui/MinusGlyph18";
import { PlusGlyph18 } from "@still/ui/icons/nucleo-ui/PlusGlyph18";
import {
	NumberInput,
	NumberInputControl,
	NumberInputDecrement,
	NumberInputGroup,
	NumberInputIncrement,
} from "@ui-sdk/react/number-input";
import {
	type ClipboardEvent,
	type FormEvent,
	type KeyboardEvent,
	memo,
	type PointerEvent,
	useRef,
	useState,
} from "react";
import {
	dragGameHours,
	formatGameHoursInput,
	GAME_HOURS_MAX,
	parseGameHoursText,
	settleGameHours,
} from "@/lib/game-hours-input";

const DRAG_PIXELS_PER_HOUR = 8;
const PLAIN_DIGITS = { useGrouping: false, maximumFractionDigits: 1 } as const;
const STEP_BUTTON_CLASS =
	"flex size-11 shrink-0 items-center justify-center rounded-full bg-card text-foreground transition-[opacity,scale] duration-150 ease-out active:scale-[0.96] disabled:opacity-40 disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:scale-100 [@media(hover:hover)]:hover:opacity-80 [@media(hover:hover)]:disabled:hover:opacity-40";

/** Tabular digits are 1ch wide; the decimal point is about half that. */
function widthInDigits(text: string): number {
	return Math.max(text.length - (text.includes(".") ? 0.5 : 0), 1);
}

/**
 * Phone keypads in many languages only offer a comma for decimals. The native
 * setter keeps React from treating the swap as already handled, which would
 * drop the change event.
 */
function commaToPoint(event: FormEvent<HTMLDivElement>): void {
	const input = event.target as HTMLInputElement;
	if (!input.value.includes(",")) return;
	const caret = input.selectionStart;
	Object.getOwnPropertyDescriptor(
		HTMLInputElement.prototype,
		"value",
	)?.set?.call(input, input.value.replace(",", "."));
	input.setSelectionRange(caret, caret);
}

/** Home and End move the caret; the number input would jump to 0 or the maximum. */
function keepCaretKeys(event: KeyboardEvent<HTMLDivElement>): void {
	if (event.key === "Home" || event.key === "End") event.stopPropagation();
}

type Drag = { startY: number; startValue: number | null; steps: number };

/**
 * Hours played: type them, use the arrow keys, hold − or +, or drag the number
 * up and down. `null` is empty, which is not the same as 0.
 */
export const GameHoursField = memo(function GameHoursField({
	id,
	initialValue,
	onChange,
	className,
}: {
	id: string;
	initialValue: number | null;
	/** Keep this stable: the field holds its own value and only reports it. */
	onChange: (hours: number | null) => void;
	className?: string;
}) {
	const [value, setValue] = useState(initialValue);
	const inputRef = useRef<HTMLInputElement>(null);
	/** What is being typed, so the number keeps its width next to the unit. */
	const [draft, setDraft] = useState<string | null>(null);
	const shown = draft ?? formatGameHoursInput(value);

	function update(next: number | null) {
		setValue(next);
		onChange(next);
	}

	/** Mouse and pen only: on touch the same gesture has to scroll the sheet. */
	const drag = useRef<Drag | null>(null);

	function startDrag(event: PointerEvent<HTMLDivElement>) {
		if (event.pointerType === "touch" || event.button !== 0) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		drag.current = { startY: event.clientY, startValue: value, steps: 0 };
	}

	function moveDrag(event: PointerEvent<HTMLDivElement>) {
		const current = drag.current;
		if (!current) return;
		const steps = Math.trunc(
			(current.startY - event.clientY) / DRAG_PIXELS_PER_HOUR,
		);
		if (steps === current.steps) return;
		drag.current = { ...current, steps };
		setDraft(null);
		update(dragGameHours(current.startValue, steps));
	}

	/** Letting go selects the number, so a plain click is ready for typing. */
	function endDrag() {
		if (!drag.current) return;
		drag.current = null;
		inputRef.current?.focus({ preventScroll: true });
		inputRef.current?.select();
	}

	function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
		event.preventDefault();
		const pasted = parseGameHoursText(event.clipboardData.getData("text"));
		if (pasted === null) return;
		setDraft(null);
		update(pasted);
	}

	return (
		<NumberInput
			value={value}
			onValueChange={(next, { reason }) => {
				if (reason !== "input-change") setDraft(null);
				update(settleGameHours(value, next, reason));
			}}
			min={0}
			max={GAME_HOURS_MAX}
			step={1}
			largeStep={10}
			smallStep={0.1}
			format={PLAIN_DIGITS}
			locale="en-US"
			className={className}
		>
			<NumberInputGroup
				className="mx-auto flex w-full max-w-64 items-center rounded-full bg-background p-1.5 [contain:layout] has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-ring has-[input:focus-visible]:outline-offset-2"
				onInputCapture={(event: FormEvent<HTMLDivElement>) => {
					commaToPoint(event);
					setDraft((event.target as HTMLInputElement).value);
				}}
				onKeyDownCapture={keepCaretKeys}
			>
				<NumberInputDecrement
					aria-label="1 hour less"
					disabled={value === null}
					className={STEP_BUTTON_CLASS}
				>
					<MinusGlyph18 aria-hidden />
				</NumberInputDecrement>
				{/* biome-ignore lint/a11y/noStaticElementInteractions: dragging is a mouse extra; the number inside does the same from the keyboard */}
				<div
					onPointerDown={startDrag}
					onPointerMove={moveDrag}
					onPointerUp={endDrag}
					onPointerCancel={() => {
						drag.current = null;
					}}
					onMouseDown={(event) => {
						// Stops the browser selecting text while the number is dragged.
						if (drag.current) event.preventDefault();
					}}
					className="flex h-11 min-w-0 flex-1 cursor-ns-resize items-center justify-center gap-1 font-semibold text-2xl"
				>
					<NumberInputControl
						ref={inputRef}
						id={id}
						role="spinbutton"
						inputMode="decimal"
						aria-valuemin={0}
						aria-valuemax={GAME_HOURS_MAX}
						aria-valuenow={value ?? undefined}
						aria-valuetext={
							value === null
								? "Empty"
								: `${formatGameHoursInput(value)} ${value === 1 ? "hour" : "hours"}`
						}
						placeholder="–"
						onPaste={handlePaste}
						onBlur={() => setDraft(null)}
						style={{ width: `${widthInDigits(shown)}ch` }}
						className="h-11 min-w-0 max-w-[8ch] cursor-[inherit] bg-transparent text-center text-foreground tabular-nums outline-none placeholder:text-muted-foreground"
					/>
					<span aria-hidden className="text-muted-foreground">
						h
					</span>
				</div>
				<NumberInputIncrement
					aria-label="1 hour more"
					className={STEP_BUTTON_CLASS}
				>
					<PlusGlyph18 aria-hidden />
				</NumberInputIncrement>
			</NumberInputGroup>
		</NumberInput>
	);
});
