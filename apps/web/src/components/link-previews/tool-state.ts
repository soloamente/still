"use client";

import { useCallback, useRef, useState } from "react";

import {
	canonicalJson,
	definitionHash,
	systemForTemplate,
} from "@/lib/link-previews/definition-hash";
import type {
	LinkPreviewEntry,
	LinkPreviewSystem,
	LinkPreviewVideo,
} from "@/lib/link-previews/types";
import { resolveEntryLayout } from "@/lib/link-previews/types";

/* ---------------------------------------------------------------- views */

export type ToolView =
	| { kind: "all" }
	| { kind: "template" }
	| { kind: "catalogue" }
	| { kind: "page"; id: string };

export function viewKey(view: ToolView): string {
	return view.kind === "page" ? `page:${view.id}` : view.kind;
}

/* ---------------------------------------------------------------- pages */

export type PageStatus = "missing" | "draft" | "saved" | "stale";

export const STATUS_LABEL: Record<PageStatus, string> = {
	missing: "Missing",
	draft: "Draft",
	saved: "Saved",
	stale: "Stale",
};

export interface ToolPage {
	entry: LinkPreviewEntry;
	/** A sitemap page with no manifest entry and no edits yet. */
	isVirtual: boolean;
}

/** Entries without their video — videos live outside drafts and undo. */
export function stripVideo(entry: LinkPreviewEntry): LinkPreviewEntry {
	const { video: _video, ...rest } = entry;
	return rest;
}

export function entriesEqual(
	a: LinkPreviewEntry,
	b: LinkPreviewEntry,
): boolean {
	return canonicalJson(stripVideo(a)) === canonicalJson(stripVideo(b));
}

function titleCase(segment: string): string {
	return segment
		.split("-")
		.filter(Boolean)
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
		.join(" ");
}

export function groupForPath(path: string): string {
	const parts = path.split("/").filter(Boolean);
	return parts.length > 1 && parts[0] ? titleCase(parts[0]) : "Pages";
}

/** A sitemap page's default draft. */
export function defaultDraft(
	path: string,
	takenIds: Set<string>,
): LinkPreviewEntry {
	const base = path === "/" ? "home" : path.slice(1).replaceAll("/", "-");
	let id = base.slice(0, 64);
	for (let n = 2; takenIds.has(id); n += 1) id = `${base.slice(0, 60)}-${n}`;
	const last = path.split("/").filter(Boolean).pop();
	return {
		id,
		path,
		title: last ? titleCase(last) : "Home",
		group: groupForPath(path),
		theme: "light",
		image: null,
		version: null,
		savedHash: null,
	};
}

/** Sidebar order: groups by first occurrence, entries in order, then sitemap-only pages. */
export function orderPages(
	entries: LinkPreviewEntry[],
	sitemapPaths: string[],
): ToolPage[] {
	const known = new Set(entries.map((e) => e.path));
	const taken = new Set(entries.map((e) => e.id));
	const virtual: LinkPreviewEntry[] = [];
	for (const path of sitemapPaths) {
		if (known.has(path)) continue;
		const draft = defaultDraft(path, taken);
		taken.add(draft.id);
		known.add(path);
		virtual.push(draft);
	}
	const groups: string[] = [];
	for (const e of [...entries, ...virtual]) {
		if (!groups.includes(e.group)) groups.push(e.group);
	}
	return groups.flatMap((group) => [
		...entries
			.filter((e) => e.group === group)
			.map((entry) => ({ entry, isVirtual: false })),
		...virtual
			.filter((e) => e.group === group)
			.map((entry) => ({ entry, isVirtual: true })),
	]);
}

export interface StatusContext {
	saved: Record<string, LinkPreviewEntry>;
	fileExists: Record<string, boolean>;
	system: LinkPreviewSystem;
}

export function pageStatus(page: ToolPage, ctx: StatusContext): PageStatus {
	if (page.isVirtual) return "missing";
	const { entry } = page;
	const savedCopy = ctx.saved[entry.id];
	if (
		!savedCopy ||
		!ctx.fileExists[entry.id] ||
		!entriesEqual(entry, savedCopy)
	) {
		return "draft";
	}
	if (!entry.savedHash) {
		return resolveEntryLayout(entry) === "image-only" ? "saved" : "stale";
	}
	return definitionHash(stripVideo(entry), ctx.system) === entry.savedHash
		? "saved"
		: "stale";
}

export function draftedSystem(
	base: LinkPreviewSystem,
	template: string,
	color: string | undefined,
): LinkPreviewSystem {
	return systemForTemplate(base, template, color);
}

/* ---------------------------------------------------------------- history */

export interface Snapshot {
	entries: LinkPreviewEntry[];
	template: string;
	color: string | undefined;
}

interface Step {
	key: string | null;
	at: number;
	before: Snapshot;
	after: Snapshot;
	viewBefore: ToolView;
	viewAfter: ToolView;
}

export interface ChangeOptions {
	/** Same key within 1000ms merges into the previous step; null never merges. */
	mergeKey: string | null;
}

const MERGE_WINDOW_MS = 1000;

function snapshotsEqual(a: Snapshot, b: Snapshot): boolean {
	return (
		a.template === b.template &&
		a.color === b.color &&
		canonicalJson(a.entries.map(stripVideo)) ===
			canonicalJson(b.entries.map(stripVideo))
	);
}

function stampEntries(
	entries: LinkPreviewEntry[],
	id: string,
	version: string | null,
	savedHash: string | null,
): LinkPreviewEntry[] {
	return entries.map((e) => (e.id === id ? { ...e, version, savedHash } : e));
}

function stampSnapshot(
	snap: Snapshot,
	id: string,
	version: string | null,
	savedHash: string | null,
): Snapshot {
	return {
		...snap,
		entries: stampEntries(snap.entries, id, version, savedHash),
	};
}

export interface ToolHistory {
	present: Snapshot;
	view: ToolView;
	setView: (view: ToolView) => void;
	change: (
		mutate: (snap: Snapshot) => Snapshot,
		options: ChangeOptions,
	) => void;
	undo: () => void;
	redo: () => void;
	/** After a save: adopt the server entry, stamping version and hash through history. */
	adoptSaved: (sent: LinkPreviewEntry, saved: LinkPreviewEntry) => void;
}

export function useToolHistory(initial: Snapshot): ToolHistory {
	const [present, setPresent] = useState(initial);
	const [view, setViewState] = useState<ToolView>({ kind: "all" });
	const past = useRef<Step[]>([]);
	const future = useRef<Step[]>([]);
	// Kept in step by `commit` and `setView`, so handlers always read the latest values.
	const presentRef = useRef(initial);
	const viewRef = useRef<ToolView>({ kind: "all" });

	const commit = useCallback((next: Snapshot) => {
		presentRef.current = next;
		setPresent(next);
	}, []);

	const setView = useCallback((next: ToolView) => {
		viewRef.current = next;
		setViewState(next);
	}, []);

	const change = useCallback(
		(mutate: (snap: Snapshot) => Snapshot, { mergeKey }: ChangeOptions) => {
			const before = presentRef.current;
			const after = mutate(before);
			if (snapshotsEqual(before, after)) return;
			const now = Date.now();
			const last = past.current.at(-1);
			if (
				mergeKey !== null &&
				last &&
				last.key === mergeKey &&
				now - last.at <= MERGE_WINDOW_MS
			) {
				past.current = [
					...past.current.slice(0, -1),
					{ ...last, after, at: now, viewAfter: viewRef.current },
				];
			} else {
				past.current = [
					...past.current,
					{
						key: mergeKey,
						at: now,
						before,
						after,
						viewBefore: viewRef.current,
						viewAfter: viewRef.current,
					},
				];
			}
			future.current = [];
			commit(after);
		},
		[commit],
	);

	const undo = useCallback(() => {
		const step = past.current.at(-1);
		if (!step) return;
		past.current = past.current.slice(0, -1);
		future.current = [...future.current, step];
		commit(step.before);
		setView(step.viewBefore);
	}, [commit, setView]);

	const redo = useCallback(() => {
		const step = future.current.at(-1);
		if (!step) return;
		future.current = future.current.slice(0, -1);
		past.current = [...past.current, { ...step, at: 0 }];
		commit(step.after);
		setView(step.viewAfter);
	}, [commit, setView]);

	const adoptSaved = useCallback(
		(sent: LinkPreviewEntry, saved: LinkPreviewEntry) => {
			const { id } = saved;
			const stamp = (snap: Snapshot) =>
				stampSnapshot(snap, id, saved.version, saved.savedHash);
			const restamp = (steps: Step[]) =>
				steps.map((s) => ({
					...s,
					before: stamp(s.before),
					after: stamp(s.after),
				}));
			past.current = restamp(past.current);
			future.current = restamp(future.current);
			const current = presentRef.current;
			const existing = current.entries.find((e) => e.id === id);
			let entries: LinkPreviewEntry[];
			if (!existing) {
				entries = [...current.entries, stripVideo(saved)];
			} else if (entriesEqual(existing, sent)) {
				entries = current.entries.map((e) =>
					e.id === id ? stripVideo(saved) : e,
				);
			} else {
				entries = stampEntries(
					current.entries,
					id,
					saved.version,
					saved.savedHash,
				);
			}
			commit({ ...current, entries });
		},
		[commit],
	);

	return { present, view, setView, change, undo, redo, adoptSaved };
}

/* ---------------------------------------------------------------- sizes */

export function formatMegabytes(bytes: number): string {
	const mb = bytes / 1_000_000;
	return `${mb < 0.1 ? mb.toFixed(2) : mb.toFixed(1)} MB`;
}

export interface PageFiles {
	imageExists: boolean;
	imageBytes: number | null;
	videoBytes: number | null;
}

export type VideoMap = Record<string, LinkPreviewVideo | undefined>;
