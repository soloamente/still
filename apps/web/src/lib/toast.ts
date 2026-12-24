import {
	createToaster,
	type Toast as QueuedToast,
	type ToastOptions as QueueOptions,
	type ToastType,
} from "@ui-sdk/core/toast";

import { toastReadTime } from "./toast-read-time";

/** A loading toast stays readable this long, so a fast result never flickers. */
const MIN_LOADING_MS = 600;

/** The title a toast is about: its poster stands in the pill and tints it. */
export interface SenseToastArt {
	title: string;
	posterUrl?: string | null;
}

export type SenseToastIcon = "heart" | "bookmark" | "link";

/** `onClick` may return a promise: the button stays busy until it settles. */
export type ToastActionOptions =
	| { label: string; onClick: () => unknown; href?: never }
	| { label: string; href: string; onClick?: never };

export interface SenseToastOptions {
	/** Reuse an id to change that toast in place instead of adding another. */
	id?: string;
	description?: string;
	/** Milliseconds. Leave out: it comes from the length of the text. */
	duration?: number;
	action?: ToastActionOptions;
	/** With art, the message says only what happened: "Added to your watchlist". */
	art?: SenseToastArt;
	icon?: SenseToastIcon;
	/** Patron score, 0-10. Counts up at the end of the pill. */
	score?: number | null;
}

export interface UndoableToastOptions {
	/** Puts things back. May return a promise; a rejection shows `failed`. */
	undo: () => unknown;
	undone?: string;
	failed?: string;
	art?: SenseToastArt;
	/** Shows a removed title's poster slumped until it is put back. */
	isRemoval?: boolean;
}

export interface PromiseToastMessages<Value> {
	loading: string;
	success: string | ((value: Value) => string);
	error: string | ((error: unknown) => string);
}

/** What the toaster needs beyond the queue's own fields. */
export interface SenseToastData {
	/** `SenseToaster` runs this clock: only the front, readable toast counts down. */
	duration: number;
	/** How many times the same message arrived while it was showing. */
	count: number;
	/** Present while the toast can still be undone; also drains its button. */
	undo?: () => void;
	isRemoval?: boolean;
	art?: SenseToastArt;
	icon?: SenseToastIcon;
	score?: number | null;
	/** Where the action goes, opened by the app router. */
	href?: string;
}

/** The queue behind `toast`, for `SenseToaster`. Everything else calls `toast`. */
export const senseToaster = createToaster<string>({
	duration: Number.POSITIVE_INFINITY,
});

export function toastData(
	item: Pick<QueuedToast<string>, "data"> | undefined,
): SenseToastData {
	return (
		(item?.data as SenseToastData | undefined) ?? {
			duration: Number.POSITIVE_INFINITY,
			count: 1,
		}
	);
}

/** A title toast leads with the title; what happened to it goes underneath. */
function headline(
	message: string,
	{ art, description }: SenseToastOptions,
): { title: string; description?: string; art?: SenseToastArt } {
	const title = art?.title.trim();
	if (!art || !title) return { title: message, description };
	return { title, description: message, art };
}

function queueOptions(
	type: ToastType,
	message: string,
	options: SenseToastOptions,
	extra: Partial<SenseToastData> = {},
): QueueOptions<string> {
	const { id, action, icon, score } = options;
	const { title, description, art } = headline(message, options);
	const text = [title, description].filter(Boolean).join(" ");
	const data: SenseToastData = {
		duration: options.duration ?? toastReadTime(text, type, Boolean(action)),
		count: 1,
		art,
		icon,
		score,
		href: action?.href,
		...extra,
	};
	return {
		...(id ? { id } : {}),
		type,
		title,
		// Always set, so reusing an id clears what the last message left behind.
		description,
		action: action && {
			label: action.label,
			onAction: () => action.onClick?.(),
		},
		data,
	};
}

function findRepeat(
	type: ToastType,
	message: string,
	options: SenseToastOptions,
): QueuedToast<string> | undefined {
	if (options.id || options.action) return undefined;
	const { title, description } = headline(message, options);
	return senseToaster
		.toasts()
		.find(
			(item) =>
				item.type === type &&
				item.title === title &&
				item.description === description &&
				!item.action,
		);
}

/** Stops the countdown while an action runs, and starts it over if that fails. */
function holdWhile(id: string, work: unknown): unknown {
	if (!(work instanceof Promise)) return work;
	const data = toastData(senseToaster.toasts().find((item) => item.id === id));
	senseToaster.update(id, {
		data: { ...data, duration: Number.POSITIVE_INFINITY },
	});
	return work.catch((error: unknown) => {
		senseToaster.update(id, { data });
		throw error;
	});
}

function show(
	type: ToastType,
	title: string,
	options: SenseToastOptions = {},
): string {
	const repeat = findRepeat(type, title, options);
	if (repeat) {
		const data = toastData(repeat);
		senseToaster.update(repeat.id, {
			data: { ...data, count: data.count + 1 },
		});
		return repeat.id;
	}
	const queued = queueOptions(type, title, options);
	const id: string = senseToaster({
		...queued,
		action: queued.action && {
			...queued.action,
			onAction: () => holdWhile(id, options.action?.onClick?.()),
		},
	});
	return id;
}

const typed =
	(type: ToastType) =>
	(title: string, options?: SenseToastOptions): string =>
		show(type, title, options);

/** An error worth trying again. `retry` runs once; failing again shows a new toast. */
function showFailed(
	message: string,
	retry: () => unknown,
	options?: SenseToastOptions,
): string {
	return show("error", message, {
		...options,
		action: { label: "Retry", onClick: async () => retry() },
	});
}

async function showPromise<Value>(
	work: () => Promise<Value>,
	messages: PromiseToastMessages<Value>,
	{
		minLoadingMs = MIN_LOADING_MS,
		...options
	}: SenseToastOptions & { minLoadingMs?: number } = {},
): Promise<Value> {
	const id = senseToaster(queueOptions("loading", messages.loading, options));
	const startedAt = Date.now();
	const finish = (type: "success" | "error", title: string): void => {
		const wait = Math.max(0, minLoadingMs - (Date.now() - startedAt));
		// `update`, not `show`: a toast dismissed while loading stays closed.
		setTimeout(
			() => senseToaster.update(id, queueOptions(type, title, {})),
			wait,
		);
	};
	try {
		const value = await work();
		finish(
			"success",
			typeof messages.success === "function"
				? messages.success(value)
				: messages.success,
		);
		return value;
	} catch (error: unknown) {
		finish(
			"error",
			typeof messages.error === "function"
				? messages.error(error)
				: messages.error,
		);
		throw error;
	}
}

function showUndoable(title: string, options: UndoableToastOptions): string {
	const {
		undo,
		undone = "Restored",
		failed = "Couldn't undo that. Try again.",
		art,
		isRemoval = false,
	} = options;
	let started = false;

	async function runUndo(): Promise<void> {
		if (started) return;
		started = true;
		// Stop the countdown first, so the toast can't leave mid-request.
		senseToaster.update(id, {
			data: { duration: Number.POSITIVE_INFINITY, count: 1, art },
		});
		try {
			await undo();
			senseToaster.update(id, queueOptions("success", undone, { art }));
		} catch (error: unknown) {
			console.error("[toast] undo failed", error);
			senseToaster.update(id, queueOptions("error", failed, { art }));
		}
	}

	const queued = queueOptions(
		"default",
		title,
		{ action: { label: "Undo", onClick: runUndo }, art },
		{ undo: () => void runUndo(), isRemoval },
	);
	const id = senseToaster({
		...queued,
		// The same toast says how the undo went, so pressing it must not close it.
		action: queued.action && { ...queued.action, dismiss: false },
	});
	return id;
}

/** Ctrl+Z / ⌘Z: undoes the newest toast that offers it. Returns whether one did. */
export function undoNewestToast(): boolean {
	const undo = senseToaster
		.toasts()
		.map((item) => toastData(item).undo)
		.find(Boolean);
	undo?.();
	return Boolean(undo);
}

/**
 * Sense's notifications. Say what happened to what ("Heat added to Favorites"),
 * never "Success". Use `undoable` for anything that can be reversed, `promise`
 * when loading turns into a result, `failed` for an error that can be retried, and an `id` for events that repeat. News
 * about a film, show or game passes `art`, so its poster carries the toast.
 */
export const toast = Object.assign(typed("default"), {
	message: typed("default"),
	success: typed("success"),
	error: typed("error"),
	warning: typed("warning"),
	info: typed("info"),
	loading: typed("loading"),
	promise: showPromise,
	failed: showFailed,
	undoable: showUndoable,
	dismiss: (id?: string): void => senseToaster.dismiss(id),
});
