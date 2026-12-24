"use client";

import {
	type ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";

import { AllView } from "@/components/link-previews/all-view";
import { CatalogueView } from "@/components/link-previews/catalogue-view";
import { PageView } from "@/components/link-previews/page-view";
import { Sidebar } from "@/components/link-previews/sidebar";
import { TemplateView } from "@/components/link-previews/template-view";
import {
	fetchSitemapPaths,
	readFileAsDataUrl,
	saveEntry,
	sourceUrl,
	uploadSource,
} from "@/components/link-previews/tool-api";
import {
	draftedSystem,
	orderPages,
	type PageFiles,
	type PageStatus,
	pageStatus,
	stripVideo,
	type ToolView,
	useToolHistory,
	type VideoMap,
} from "@/components/link-previews/tool-state";
import { LINK_PREVIEWS_TOOL_CSS } from "@/components/link-previews/tool-styles";
import type { VideoState } from "@/components/link-previews/video-controls";
import { makeLinkPreviewPng } from "@/lib/link-previews/capture";
import {
	type LinkPreviewTemplateName,
	resolveTemplateName,
	templateUses,
} from "@/lib/link-previews/template-names";
import {
	isSheetImage,
	type LinkPreviewEntry,
	type LinkPreviewManifest,
	type LinkPreviewSheetSource,
	type LinkPreviewSourceOption,
} from "@/lib/link-previews/types";
import type { OgCatalogueConfig } from "@/lib/og/og-catalogue-card";

type LinkPreviewsToolProps = {
	manifest: LinkPreviewManifest;
	files: Record<string, PageFiles>;
	sources: LinkPreviewSourceOption[];
	registryPath: string | null;
	catalogue: OgCatalogueConfig;
};

const TEXT_INPUT_TYPES = new Set([
	"text",
	"search",
	"url",
	"tel",
	"email",
	"password",
	"number",
]);

function isTextField(target: EventTarget | null): boolean {
	if (target instanceof HTMLTextAreaElement) return true;
	return (
		target instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(target.type)
	);
}

export function LinkPreviewsTool({
	manifest,
	files,
	sources: initialSources,
	registryPath,
	catalogue,
}: LinkPreviewsToolProps) {
	const history = useToolHistory({
		entries: manifest.entries.map(stripVideo),
		template: resolveTemplateName(manifest.system.template),
		color: manifest.system.color,
	});
	const { present, view, setView } = history;
	const [saved, setSaved] = useState<Record<string, LinkPreviewEntry>>(() =>
		Object.fromEntries(manifest.entries.map((e) => [e.id, stripVideo(e)])),
	);
	const [fileInfo, setFileInfo] = useState<Record<string, PageFiles>>(files);
	const [videos, setVideos] = useState<VideoMap>(() =>
		Object.fromEntries(manifest.entries.map((e) => [e.id, e.video])),
	);
	const [sources, setSources] = useState(initialSources);
	const [sitemapPaths, setSitemapPaths] = useState<string[]>([]);
	const [originalSheets] = useState<Record<string, LinkPreviewSheetSource>>(
		() =>
			Object.fromEntries(
				manifest.entries.flatMap((e) =>
					isSheetImage(e.image) ? [[e.id, e.image]] : [],
				),
			),
	);
	const [pageErrors, setPageErrors] = useState<Record<string, string>>({});
	const [savingId, setSavingId] = useState<string | null>(null);
	const [batch, setBatch] = useState<{ index: number; total: number } | null>(
		null,
	);
	const [batchNote, setBatchNote] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;
		fetchSitemapPaths().then((paths) => {
			if (!cancelled) setSitemapPaths(paths);
		});
		return () => {
			cancelled = true;
		};
	}, []);

	const template = resolveTemplateName(present.template);
	const sendsColor =
		templateUses(template).color || manifest.system.color !== undefined;
	const system = useMemo(
		() => draftedSystem(manifest.system, template, present.color),
		[manifest.system, template, present.color],
	);
	const pages = useMemo(
		() => orderPages(present.entries, sitemapPaths),
		[present.entries, sitemapPaths],
	);
	const statuses = useMemo(() => {
		const fileExists = Object.fromEntries(
			Object.entries(fileInfo).map(([id, info]) => [id, info.imageExists]),
		);
		return Object.fromEntries(
			pages.map((page) => [
				page.entry.id,
				pageStatus(page, { saved, fileExists, system }),
			]),
		) as Record<string, PageStatus>;
	}, [pages, saved, fileInfo, system]);

	const latest = useRef({
		pages,
		statuses,
		system,
		template,
		color: present.color,
	});
	useEffect(() => {
		latest.current = {
			pages,
			statuses,
			system,
			template,
			color: present.color,
		};
	}, [pages, statuses, system, template, present.color]);

	const currentPage =
		view.kind === "page"
			? pages.find((p) => p.entry.id === view.id)
			: undefined;
	const activeView: ToolView =
		view.kind === "page" && !currentPage ? { kind: "all" } : view;

	/* ------------------------------------------------------------ keyboard undo */

	const { undo, redo } = history;
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.altKey || isTextField(event.target)) return;
			const mod = event.metaKey || event.ctrlKey;
			if (!mod) return;
			const key = event.key.toLowerCase();
			if (key === "z" && !event.shiftKey) {
				event.preventDefault();
				undo();
			} else if (
				(key === "z" && event.shiftKey) ||
				(key === "y" && event.ctrlKey && !event.metaKey)
			) {
				event.preventDefault();
				redo();
			}
		};
		window.addEventListener("keydown", onKeyDown, { capture: true });
		return () =>
			window.removeEventListener("keydown", onKeyDown, { capture: true });
	}, [undo, redo]);

	/* ------------------------------------------------------------ edits */

	const { change } = history;
	const editPage = useCallback(
		(
			id: string,
			mutate: (e: LinkPreviewEntry) => LinkPreviewEntry,
			mergeKey: string | null,
		) => {
			change(
				(snap) => {
					const existing = snap.entries.find((e) => e.id === id);
					if (existing) {
						return {
							...snap,
							entries: snap.entries.map((e) => (e.id === id ? mutate(e) : e)),
						};
					}
					const virtual = latest.current.pages.find(
						(p) => p.entry.id === id,
					)?.entry;
					return virtual
						? { ...snap, entries: [...snap.entries, mutate(virtual)] }
						: snap;
				},
				{ mergeKey },
			);
		},
		[change],
	);

	const upload = async (
		file: File,
	): Promise<LinkPreviewSourceOption | string> => {
		const data = await readFileAsDataUrl(file);
		const result = await uploadSource({ name: file.name, data });
		if (!result.ok) return result.error;
		const source = result.value.source;
		setSources((prev) =>
			prev.some((s) => s.src === source.src)
				? prev
				: [...prev, source].sort((a, b) => a.label.localeCompare(b.label)),
		);
		return source;
	};

	const handleVideoChange = (id: string, next: VideoState) => {
		setVideos((prev) => ({ ...prev, [id]: next.video }));
		setFileInfo((prev) => {
			const info = prev[id] ?? {
				imageExists: false,
				imageBytes: null,
				videoBytes: null,
			};
			return { ...prev, [id]: { ...info, videoBytes: next.videoBytes } };
		});
	};

	/* ------------------------------------------------------------ saving */

	const { adoptSaved } = history;
	const savePage = useCallback(
		async (id: string): Promise<string | null> => {
			const { pages: now, system: sys, template: tpl, color } = latest.current;
			const entry = now.find((p) => p.entry.id === id)?.entry;
			if (!entry) return "This page no longer exists.";
			try {
				const png = await makeLinkPreviewPng(entry, sys, sourceUrl);
				const result = await saveEntry({
					entry: stripVideo(entry),
					png,
					template: tpl,
					...(sendsColor && color ? { color } : {}),
				});
				if (!result.ok) return result.error;
				const stored = stripVideo(result.value.entry);
				setSaved((prev) => ({ ...prev, [id]: stored }));
				setFileInfo((prev) => ({
					...prev,
					[id]: {
						imageExists: true,
						imageBytes: result.value.bytes,
						videoBytes: prev[id]?.videoBytes ?? null,
					},
				}));
				adoptSaved(entry, result.value.entry);
				return null;
			} catch (error) {
				return error instanceof Error
					? error.message
					: "The image could not be saved.";
			}
		},
		[adoptSaved, sendsColor],
	);

	const saveOne = async (id: string) => {
		setSavingId(id);
		const error = await savePage(id);
		setSavingId(null);
		setPageErrors((prev) => {
			const { [id]: _gone, ...rest } = prev;
			return error ? { ...rest, [id]: error } : rest;
		});
	};

	const saveAll = async () => {
		const queue = latest.current.pages
			.map((p) => p.entry.id)
			.filter((id) => latest.current.statuses[id] !== "saved");
		const failures: string[] = [];
		const errors: Record<string, string> = {};
		for (const [index, id] of queue.entries()) {
			setBatch({ index: index + 1, total: queue.length });
			const error = await savePage(id);
			if (error) {
				failures.push(error);
				errors[id] = error;
			}
		}
		setBatch(null);
		setPageErrors((prev) => {
			const next = { ...prev };
			for (const id of queue) delete next[id];
			return { ...next, ...errors };
		});
		setBatchNote(
			failures.length
				? `${failures.length} of ${queue.length} couldn’t be saved: ${failures[0]}`
				: null,
		);
	};

	/* ------------------------------------------------------------ header */

	const needsSaving = pages.some((p) => statuses[p.entry.id] !== "saved");
	let heading = "All";
	let action: ReactNode = null;
	let note: string | null = null;
	if (activeView.kind === "template") heading = "Template";
	if (activeView.kind === "catalogue") heading = "Catalogue";
	if (activeView.kind === "page" && currentPage) {
		const id = currentPage.entry.id;
		heading = currentPage.entry.path;
		note = pageErrors[id] ?? null;
		if (statuses[id] !== "saved") {
			action = (
				<button
					type="button"
					className="lp-primary"
					disabled={savingId === id || batch !== null}
					onClick={() => void saveOne(id)}
				>
					{savingId === id ? "Saving…" : "Save"}
				</button>
			);
		}
	} else if (activeView.kind !== "catalogue") {
		note = batchNote;
		if (needsSaving || batch) {
			action = (
				<button
					type="button"
					className="lp-primary"
					disabled={batch !== null || savingId !== null}
					onClick={() => void saveAll()}
				>
					{batch ? `Saving ${batch.index} of ${batch.total}…` : "Save all"}
				</button>
			);
		}
	}

	/* ------------------------------------------------------------ render */

	let content: ReactNode;
	if (activeView.kind === "page" && currentPage) {
		const id = currentPage.entry.id;
		content = (
			<PageView
				key={id}
				entry={currentPage.entry}
				system={system}
				sources={sources}
				originalSheet={originalSheets[id] ?? null}
				hasEntry={Boolean(saved[id])}
				video={videos[id]}
				imageBytes={fileInfo[id]?.imageBytes ?? null}
				videoBytes={fileInfo[id]?.videoBytes ?? null}
				onEdit={(mutate, mergeKey) => editPage(id, mutate, mergeKey)}
				onUpload={upload}
				onVideoChange={(next) => handleVideoChange(id, next)}
			/>
		);
	} else if (activeView.kind === "catalogue") {
		content = <CatalogueView initialConfig={catalogue} />;
	} else if (activeView.kind === "template") {
		content = (
			<TemplateView
				pages={pages}
				baseSystem={manifest.system}
				template={template}
				color={present.color}
				registryPath={registryPath}
				onTemplate={(name: LinkPreviewTemplateName) =>
					change((snap) => ({ ...snap, template: name }), { mergeKey: null })
				}
				onColor={(next) =>
					change((snap) => ({ ...snap, color: next.toLowerCase() }), {
						mergeKey: "color",
					})
				}
			/>
		);
	} else {
		content = (
			<AllView
				pages={pages}
				statuses={statuses}
				videos={videos}
				system={system}
				onOpen={(id) => setView({ kind: "page", id })}
			/>
		);
	}

	return (
		<div className="lp-root">
			<style>{LINK_PREVIEWS_TOOL_CSS}</style>
			<Sidebar
				pages={pages}
				statuses={statuses}
				view={activeView}
				onSelect={setView}
			/>
			<main className="lp-canvas">
				<header className="lp-header">
					<h1 className="lp-title">{heading}</h1>
					<div className="lp-header-actions">
						{note ? (
							<span className="lp-note" role="status">
								{note}
							</span>
						) : null}
						{action}
					</div>
				</header>
				<div className="lp-content">{content}</div>
			</main>
		</div>
	);
}
