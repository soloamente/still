"use client";

import { Button } from "@still/ui/components/button";
import { Input } from "@still/ui/components/input";
import { Label } from "@still/ui/components/label";
import { Textarea } from "@still/ui/components/textarea";
import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useId, useState } from "react";

import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { api } from "@/lib/api";
import { normalizeJournalSlug } from "@/lib/journal-slug";
import { errorMessage } from "@/lib/staff-error-message";
import { toast } from "@/lib/toast";

import {
	StaffTable,
	type StaffTableColumn,
	StaffTableNote,
	StaffTableRow,
} from "./staff-table";
import {
	STAFF_BUTTON_CLASSNAME,
	STAFF_DETAIL_CARD_CLASSNAME,
	STAFF_FIELD_CLASSNAME,
	STAFF_SEGMENTED_CLASSNAMES,
	StaffSmallFilter,
	StaffTextAction,
	StaffToolbarRow,
} from "./staff-text-filter";

type JournalStatus = "draft" | "published";

type StaffJournalPost = {
	id: string;
	slug: string;
	title: string;
	dek: string | null;
	body: string;
	heroImageUrl: string | null;
	status: JournalStatus;
	publishedAt: string | null;
	tags: string[];
	createdAt: string;
	updatedAt: string;
};

type JournalFormState = {
	title: string;
	slug: string;
	dek: string;
	heroImageUrl: string;
	body: string;
	tags: string;
	status: JournalStatus;
};

const EMPTY_FORM: JournalFormState = {
	title: "",
	slug: "",
	dek: "",
	heroImageUrl: "",
	body: "",
	tags: "",
	status: "draft",
};

function postToForm(post: StaffJournalPost): JournalFormState {
	return {
		title: post.title,
		slug: post.slug,
		dek: post.dek ?? "",
		heroImageUrl: post.heroImageUrl ?? "",
		body: post.body,
		tags: post.tags.join(", "),
		status: post.status,
	};
}

function parseTagsInput(raw: string): string[] {
	return raw
		.split(",")
		.map((tag) => tag.trim())
		.filter((tag) => tag.length > 0);
}

type JournalFilter = "all" | JournalStatus;

const FILTER_OPTIONS = [
	{ id: "all", label: "All" },
	{ id: "draft", label: "Drafts" },
	{ id: "published", label: "Published" },
] as const satisfies readonly { id: JournalFilter; label: string }[];

const JOURNAL_COLUMNS: StaffTableColumn[] = [
	{ label: "Title" },
	{ label: "Slug" },
	{ label: "Tags" },
	{ label: "Updated", align: "right" },
	{ label: "Status", align: "right" },
];
const JOURNAL_TEMPLATE =
	"minmax(0,2fr) minmax(0,1.4fr) minmax(0,1fr) minmax(0,0.9fr) minmax(0,0.7fr)";

const UPDATED_FORMAT = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric",
	year: "numeric",
});

function formatUpdated(value: unknown): string {
	const date = value instanceof Date ? value : new Date(String(value));
	return Number.isNaN(date.getTime()) ? "—" : UPDATED_FORMAT.format(date);
}

/**
 * Staff journal editor — create, draft, publish, and patch editorial posts.
 * Lists every row via `GET /api/journal/manage` (includes drafts).
 */
export function StaffJournalPanel() {
	const [posts, setPosts] = useState<StaffJournalPost[]>([]);
	const [loading, setLoading] = useState(true);
	const [busy, setBusy] = useState(false);
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [form, setForm] = useState<JournalFormState>(EMPTY_FORM);
	const [isComposingNew, setIsComposingNew] = useState(false);
	const [filter, setFilter] = useState<JournalFilter>("all");
	const fieldIdBase = useId();

	const loadPosts = useCallback(async () => {
		setLoading(true);
		try {
			const res = await api.api.journal.manage.get();
			if (res.error) {
				toast.error(
					errorMessage(res.error.value, "Couldn't load journal posts"),
				);
				return;
			}
			const data = res.data as { items?: StaffJournalPost[] } | null;
			setPosts(data?.items ?? []);
		} catch {
			toast.error("Couldn't load journal posts");
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void loadPosts();
	}, [loadPosts]);

	const closeEditor = () => {
		setSelectedId(null);
		setIsComposingNew(false);
		setForm(EMPTY_FORM);
	};

	const togglePost = (post: StaffJournalPost) => {
		if (post.id === selectedId) {
			closeEditor();
			return;
		}
		setIsComposingNew(false);
		setSelectedId(post.id);
		setForm(postToForm(post));
	};

	const startNewPost = () => {
		setSelectedId(null);
		setForm(EMPTY_FORM);
		setIsComposingNew(true);
	};

	const updateField = <K extends keyof JournalFormState>(
		key: K,
		value: JournalFormState[K],
	) => {
		setForm((prev) => {
			const next = { ...prev, [key]: value };
			// Auto-slug from title while composing a new post (staff can override).
			if (key === "title" && selectedId == null) {
				next.slug = normalizeJournalSlug(String(value));
			}
			return next;
		});
	};

	const buildPayload = (status: JournalStatus) => ({
		title: form.title.trim(),
		slug: form.slug.trim() || undefined,
		dek: form.dek.trim() || null,
		body: form.body,
		heroImageUrl: form.heroImageUrl.trim() || null,
		status,
		tags: parseTagsInput(form.tags),
	});

	async function save(status: JournalStatus) {
		if (!form.title.trim()) {
			toast.error("Title is required");
			return;
		}
		if (!form.body.trim()) {
			toast.error("Body is required");
			return;
		}

		setBusy(true);
		try {
			const payload = buildPayload(status);

			if (selectedId) {
				const res = await api.api.journal
					.posts({ id: selectedId })
					.patch(payload);
				if (res.error) {
					toast.error(errorMessage(res.error.value, "Couldn't save post"));
					return;
				}
				const updated = res.data as unknown as StaffJournalPost;
				setPosts((prev) =>
					prev.map((row) => (row.id === updated.id ? updated : row)),
				);
				setForm(postToForm(updated));
				toast.success(
					status === "published" ? "Post published" : "Draft saved",
				);
			} else {
				const res = await api.api.journal.post(payload);
				if (res.error) {
					toast.error(errorMessage(res.error.value, "Couldn't create post"));
					return;
				}
				const created = res.data as unknown as StaffJournalPost;
				setPosts((prev) => [created, ...prev]);
				setIsComposingNew(false);
				setSelectedId(created.id);
				setForm(postToForm(created));
				toast.success(
					status === "published" ? "Post published" : "Draft created",
				);
			}
		} catch {
			toast.error("Save failed");
		} finally {
			setBusy(false);
		}
	}

	async function removeSelected() {
		if (!selectedId) return;
		if (!window.confirm("Delete this journal post? This cannot be undone.")) {
			return;
		}

		setBusy(true);
		try {
			const res = await api.api.journal.posts({ id: selectedId }).delete();
			if (res.error) {
				toast.error(errorMessage(res.error.value, "Couldn't delete post"));
				return;
			}
			setPosts((prev) => prev.filter((row) => row.id !== selectedId));
			closeEditor();
			toast.success("Post deleted");
		} catch {
			toast.error("Delete failed");
		} finally {
			setBusy(false);
		}
	}

	const selectedPost = selectedId
		? posts.find((row) => row.id === selectedId)
		: null;
	const visiblePosts =
		filter === "all" ? posts : posts.filter((post) => post.status === filter);

	const editor: ReactNode = (
		<form
			className={STAFF_DETAIL_CARD_CLASSNAME}
			onSubmit={(event) => {
				event.preventDefault();
				void save(form.status);
			}}
		>
			<div className="flex flex-col gap-2">
				<Label htmlFor={`${fieldIdBase}-title`}>Title</Label>
				<Input
					className={STAFF_FIELD_CLASSNAME}
					id={`${fieldIdBase}-title`}
					value={form.title}
					onChange={(event) => updateField("title", event.target.value)}
					placeholder="Why taste maps matter"
					required
				/>
			</div>

			<div className="flex flex-col gap-2">
				<Label htmlFor={`${fieldIdBase}-slug`}>Slug</Label>
				<Input
					className={STAFF_FIELD_CLASSNAME}
					id={`${fieldIdBase}-slug`}
					value={form.slug}
					onChange={(event) => updateField("slug", event.target.value)}
					placeholder="why-taste-maps-matter"
				/>
			</div>

			<div className="flex flex-col gap-2">
				<Label htmlFor={`${fieldIdBase}-dek`}>Dek</Label>
				<Input
					className={STAFF_FIELD_CLASSNAME}
					id={`${fieldIdBase}-dek`}
					value={form.dek}
					onChange={(event) => updateField("dek", event.target.value)}
					placeholder="One-line summary for cards and SEO"
				/>
			</div>

			<div className="flex flex-col gap-2">
				<Label htmlFor={`${fieldIdBase}-hero`}>Hero image URL</Label>
				<Input
					className={STAFF_FIELD_CLASSNAME}
					id={`${fieldIdBase}-hero`}
					value={form.heroImageUrl}
					onChange={(event) => updateField("heroImageUrl", event.target.value)}
					placeholder="https://…"
				/>
			</div>

			<div className="flex flex-col gap-2">
				<Label htmlFor={`${fieldIdBase}-tags`}>Tags</Label>
				<Input
					className={STAFF_FIELD_CLASSNAME}
					id={`${fieldIdBase}-tags`}
					value={form.tags}
					onChange={(event) => updateField("tags", event.target.value)}
					placeholder="culture, editorial"
				/>
			</div>

			<div className="flex flex-col gap-2">
				<Label htmlFor={`${fieldIdBase}-body`}>Body (Markdown)</Label>
				<Textarea
					id={`${fieldIdBase}-body`}
					value={form.body}
					onChange={(event) => updateField("body", event.target.value)}
					rows={14}
					className={cn(
						STAFF_FIELD_CLASSNAME,
						"min-h-[16rem] font-mono text-sm",
					)}
					placeholder="## Section heading&#10;&#10;Paragraph copy…"
					required
				/>
			</div>

			<div className="flex flex-col gap-2">
				<p className="font-medium text-sm">Status</p>
				<SegmentedPillToolbar
					layoutId="staff-journal-status"
					aria-label="Journal post status"
					value={form.status}
					onChange={(next) => updateField("status", next)}
					options={[
						{ id: "draft", label: "Draft" },
						{ id: "published", label: "Published" },
					]}
				/>
			</div>

			<div className="flex flex-wrap items-center gap-2 pt-1">
				<Button
					type="submit"
					className={STAFF_BUTTON_CLASSNAME}
					disabled={busy}
				>
					{form.status === "published" ? "Publish" : "Save draft"}
				</Button>
				<Button
					type="button"
					variant="secondary"
					className={STAFF_BUTTON_CLASSNAME}
					disabled={busy}
					onClick={() => void save("published")}
				>
					Publish now
				</Button>
				{selectedPost?.status === "published" ? (
					<Link
						href={`/journal/${selectedPost.slug}`}
						className="text-muted-foreground text-sm transition-colors [@media(hover:hover)]:hover:text-foreground"
						target="_blank"
						rel="noopener noreferrer"
					>
						View live
					</Link>
				) : null}
				{selectedId ? (
					<Button
						type="button"
						variant="destructive"
						className={cn(STAFF_BUTTON_CLASSNAME, "ml-auto")}
						disabled={busy}
						onClick={() => void removeSelected()}
					>
						Delete
					</Button>
				) : null}
			</div>
		</form>
	);

	return (
		<>
			<StaffToolbarRow
				start={
					<StaffSmallFilter
						aria-label="Journal status"
						value={filter}
						options={FILTER_OPTIONS}
						onChange={setFilter}
					/>
				}
				end={
					isComposingNew ? (
						<StaffTextAction onClick={closeEditor}>Cancel</StaffTextAction>
					) : (
						<StaffTextAction onClick={startNewPost}>
							New article
						</StaffTextAction>
					)
				}
			/>
			{isComposingNew ? <div className="px-1 pb-6">{editor}</div> : null}
			<StaffTable template={JOURNAL_TEMPLATE} columns={JOURNAL_COLUMNS}>
				{loading ? <StaffTableNote>Loading…</StaffTableNote> : null}
				{!loading && visiblePosts.length === 0 ? (
					<StaffTableNote>
						{posts.length === 0
							? "No posts yet. Start with New article."
							: "No posts in this filter."}
					</StaffTableNote>
				) : null}
				{visiblePosts.map((post) => (
					<StaffTableRow
						key={post.id}
						columns={JOURNAL_COLUMNS}
						isSelected={post.id === selectedId}
						onSelect={() => togglePost(post)}
						cells={[
							post.title,
							`/${post.slug}`,
							post.tags.length > 0 ? post.tags.join(", ") : "—",
							formatUpdated(post.updatedAt),
							<span
								key="status"
								className={cn(post.status === "draft" && "text-desert-orange")}
							>
								{post.status === "published" ? "Published" : "Draft"}
							</span>,
						]}
					>
						{editor}
					</StaffTableRow>
				))}
			</StaffTable>
		</>
	);
}
