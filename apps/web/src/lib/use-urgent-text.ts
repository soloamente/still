"use client";

import { startTransition, useOptimistic } from "react";
import { flushSync } from "react-dom";

/**
 * Text that draws the moment it is typed while its owner, which may redraw a
 * whole page of results, catches up in the background.
 *
 * Call `settle` before anything that reads the owner's copy, such as submitting:
 * after it returns, the owner has rendered with exactly what is in the field.
 */
export function useUrgentText(
	value: string,
	onValueChange: (value: string) => void,
) {
	const [text, showText] = useOptimistic(value);

	const changeText = (next: string) => {
		startTransition(() => {
			showText(next);
			onValueChange(next);
		});
	};
	const settle = () => {
		if (text !== value) flushSync(() => onValueChange(text));
	};

	return { text, changeText, settle };
}
