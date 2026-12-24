"use client";

import { useEffect, useRef } from "react";

export type RatingKeyActions = {
	score: (rating: number) => void;
	next: () => void;
	skip: () => void;
	favorite: () => void;
	undo: () => void;
};

/** Typing, menus and buttons keep their own keys. */
function ownsKey(target: EventTarget | null, key: string): boolean {
	if (!(target instanceof HTMLElement)) return false;
	if (target.closest("input, textarea, select, [contenteditable=true]")) {
		return true;
	}
	return key === "Enter" && target.closest("button, a") != null;
}

/** Score with 1 to 9 and 0 for 10, Enter for next, S to skip, F, Backspace. */
export function useRatingKeys(isActive: boolean, actions: RatingKeyActions) {
	const latest = useRef(actions);
	useEffect(() => {
		latest.current = actions;
	});

	useEffect(() => {
		if (!isActive) return;
		function onKeyDown(event: KeyboardEvent) {
			if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) {
				return;
			}
			if (ownsKey(event.target, event.key)) return;
			const run = latest.current;
			const key = event.key.toLowerCase();
			if (/^\d$/.test(key)) run.score(key === "0" ? 10 : Number(key));
			else if (key === "enter") run.next();
			else if (key === "s") run.skip();
			else if (key === "f") run.favorite();
			else if (key === "backspace") run.undo();
			else return;
			event.preventDefault();
		}
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [isActive]);
}
