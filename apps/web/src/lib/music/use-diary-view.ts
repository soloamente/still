import { useSyncExternalStore } from "react";

export const DIARY_VIEWS = ["covers", "wall", "list"] as const;
export type DiaryView = (typeof DIARY_VIEWS)[number];

const KEY = "still:music-diary-view:v1";
const listeners = new Set<() => void>();
/** Holds the choice when the browser keeps no storage. */
let chosen: DiaryView | null = null;

function read(): DiaryView {
	if (chosen) return chosen;
	try {
		const stored = localStorage.getItem(KEY);
		return DIARY_VIEWS.find((view) => view === stored) ?? "covers";
	} catch {
		return "covers";
	}
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

function choose(view: DiaryView) {
	chosen = view;
	try {
		localStorage.setItem(KEY, view);
	} catch {
		// Private windows can refuse storage; the choice still holds until reload.
	}
	for (const listener of listeners) listener();
}

/** How the diary's music is laid out, remembered on this device. */
export function useDiaryView() {
	const view = useSyncExternalStore(subscribe, read, (): DiaryView => "covers");
	return [view, choose] as const;
}
