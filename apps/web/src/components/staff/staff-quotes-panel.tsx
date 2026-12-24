"use client";

import { Button } from "@still/ui/components/button";
import { Input } from "@still/ui/components/input";
import { Label } from "@still/ui/components/label";
import { Textarea } from "@still/ui/components/textarea";
import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";

import { QuoteTvEpisodePicker } from "@/components/quote/quote-tv-episode-picker";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { api } from "@/lib/api";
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
	StaffToolbarRow,
} from "./staff-text-filter";

type StaffQuotesMode = "queue" | "publish";

type ListingKind = "movie" | "tv";

const MODE_OPTIONS = [
	{ id: "queue", label: "Queue" },
	{ id: "publish", label: "Publish" },
] as const satisfies readonly { id: StaffQuotesMode; label: string }[];

const QUEUE_COLUMNS: StaffTableColumn[] = [
	{ label: "Quote" },
	{ label: "Title" },
	{ label: "Submitted by" },
	{ label: "When", align: "right" },
];
const QUEUE_TEMPLATE =
	"minmax(0,2.4fr) minmax(0,1.2fr) minmax(0,1.2fr) minmax(0,0.8fr)";

const SUBMITTED_FORMAT = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric",
});

function formatSubmitted(iso: string): string {
	const date = new Date(iso);
	return Number.isNaN(date.getTime()) ? "—" : SUBMITTED_FORMAT.format(date);
}

type QuoteSubmissionRow = {
	id: string;
	status: "pending" | "approved" | "rejected";
	body: string;
	speaker: string | null;
	timestampLabel: string | null;
	movieId: number | null;
	tvId: number | null;
	seasonNumber: number | null;
	episodeNumber: number | null;
	listingTitle: string | null;
	submitter: {
		userId: string;
		handle: string | null;
		displayName: string | null;
	};
	createdAt: string;
	staffNote: string | null;
	resolvedQuoteId: string | null;
};

type PublishFormState = {
	kind: ListingKind;
	movieId: string;
	tvId: string;
	seasonNumber: number | null;
	episodeNumber: number | null;
	body: string;
	speaker: string;
	timestamp: string;
};

const EMPTY_PUBLISH_FORM: PublishFormState = {
	kind: "movie",
	movieId: "",
	tvId: "",
	seasonNumber: null,
	episodeNumber: null,
	body: "",
	speaker: "",
	timestamp: "",
};

function submissionListingHref(row: QuoteSubmissionRow): string | null {
	if (row.movieId != null) {
		return `/movies/${row.movieId}?view=quotes`;
	}
	if (
		row.tvId != null &&
		row.seasonNumber != null &&
		row.episodeNumber != null
	) {
		const params = new URLSearchParams({
			view: "quotes",
			season: String(row.seasonNumber),
			episode: String(row.episodeNumber),
		});
		return `/tv/${row.tvId}?${params.toString()}`;
	}
	return null;
}

function publishListingHref(form: PublishFormState): string | null {
	if (form.kind === "movie") {
		const movieId = Number.parseInt(form.movieId, 10);
		if (!Number.isFinite(movieId)) return null;
		return `/movies/${movieId}?view=quotes`;
	}
	const tvId = Number.parseInt(form.tvId, 10);
	if (
		!Number.isFinite(tvId) ||
		form.seasonNumber == null ||
		form.episodeNumber == null
	) {
		return null;
	}
	const params = new URLSearchParams({
		view: "quotes",
		season: String(form.seasonNumber),
		episode: String(form.episodeNumber),
	});
	return `/tv/${tvId}?${params.toString()}`;
}

function formatSubmitter(row: QuoteSubmissionRow): string {
	if (row.submitter.displayName?.trim()) {
		return row.submitter.handle
			? `${row.submitter.displayName} (@${row.submitter.handle})`
			: row.submitter.displayName;
	}
	return row.submitter.handle ? `@${row.submitter.handle}` : "Patron";
}

/**
 * Staff quotes — moderation queue plus direct publish (no patron submission row).
 */
export function StaffQuotesPanel() {
	const [mode, setMode] = useState<StaffQuotesMode>("queue");
	const [submissions, setSubmissions] = useState<QuoteSubmissionRow[]>([]);
	const [loadingQueue, setLoadingQueue] = useState(true);
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [rejectNote, setRejectNote] = useState("");
	const [queueBusy, setQueueBusy] = useState(false);
	const [publishForm, setPublishForm] =
		useState<PublishFormState>(EMPTY_PUBLISH_FORM);
	const [publishBusy, setPublishBusy] = useState(false);
	const [importBusy, setImportBusy] = useState(false);
	const fieldIdBase = useId();

	const loadQueue = useCallback(async () => {
		setLoadingQueue(true);
		try {
			const res = await api.api.quotes.submissions.get({
				query: { status: "pending" },
			});
			if (res.error) {
				toast.error(
					errorMessage(res.error.value, "Couldn't load quote submissions"),
				);
				return;
			}
			const data = res.data as unknown as {
				items?: QuoteSubmissionRow[];
			} | null;
			const items = (data?.items ?? []).map((row) => ({
				...row,
				createdAt:
					typeof row.createdAt === "string"
						? row.createdAt
						: new Date(row.createdAt).toISOString(),
			}));
			setSubmissions(items);
			setSelectedId((prev) => {
				if (prev && items.some((row) => row.id === prev)) return prev;
				return null;
			});
		} catch {
			toast.error("Couldn't load quote submissions");
		} finally {
			setLoadingQueue(false);
		}
	}, []);

	useEffect(() => {
		void loadQueue();
	}, [loadQueue]);

	const selectedSubmission = selectedId
		? submissions.find((row) => row.id === selectedId)
		: null;

	async function approveSelected() {
		if (!selectedSubmission) return;
		setQueueBusy(true);
		try {
			const res = await api.api.quotes
				.submissions({ id: selectedSubmission.id })
				.approve.post();
			if (res.error) {
				toast.error(
					errorMessage(res.error.value, "Couldn't approve submission"),
				);
				return;
			}
			toast.success("Quote published");
			setRejectNote("");
			await loadQueue();
		} catch {
			toast.error("Approve failed");
		} finally {
			setQueueBusy(false);
		}
	}

	async function rejectSelected() {
		if (!selectedSubmission) return;
		setQueueBusy(true);
		try {
			const res = await api.api.quotes
				.submissions({ id: selectedSubmission.id })
				.reject.post({
					staffNote: rejectNote.trim() || null,
				});
			if (res.error) {
				toast.error(
					errorMessage(res.error.value, "Couldn't reject submission"),
				);
				return;
			}
			toast.success("Submission rejected");
			setRejectNote("");
			await loadQueue();
		} catch {
			toast.error("Reject failed");
		} finally {
			setQueueBusy(false);
		}
	}

	function buildStaffPublishPayload() {
		const body = publishForm.body.trim();
		const speaker = publishForm.speaker.trim();
		const timestamp = publishForm.timestamp.trim();
		if (publishForm.kind === "movie") {
			const movieId = Number.parseInt(publishForm.movieId, 10);
			if (!Number.isFinite(movieId)) {
				throw new Error("Enter a valid TMDb movie id");
			}
			return {
				body,
				speaker: speaker || null,
				timestamp: timestamp || null,
				movieId,
				tvId: null,
				seasonNumber: null,
				episodeNumber: null,
			};
		}
		const tvId = Number.parseInt(publishForm.tvId, 10);
		if (!Number.isFinite(tvId)) {
			throw new Error("Enter a valid TMDb TV id");
		}
		if (publishForm.seasonNumber == null || publishForm.episodeNumber == null) {
			throw new Error("Pick season and episode for TV quotes");
		}
		return {
			body,
			speaker: speaker || null,
			timestamp: timestamp || null,
			movieId: null,
			tvId,
			seasonNumber: publishForm.seasonNumber,
			episodeNumber: publishForm.episodeNumber,
		};
	}

	async function importCatalogForMovie() {
		const movieId = Number.parseInt(publishForm.movieId, 10);
		if (!Number.isFinite(movieId)) {
			toast.error("Enter a valid TMDb movie id");
			return;
		}
		setImportBusy(true);
		try {
			const res = await api.api.quotes.import.post({ movieId });
			if (res.error) {
				toast.error(
					errorMessage(
						res.error.value,
						"Import failed — check QUOTE_API_PROVIDER (moviefamous is free) and QUOTE_IMPORT_ENABLED",
					),
				);
				return;
			}
			const data = res.data as {
				inserted?: number;
				updated?: number;
				skippedProtected?: number;
				skippedListing?: number;
			};
			toast.success(
				`Imported ${data.inserted ?? 0} · updated ${data.updated ?? 0}`,
			);
		} catch {
			toast.error("Import failed");
		} finally {
			setImportBusy(false);
		}
	}

	async function publishStaffQuote() {
		if (!publishForm.body.trim()) {
			toast.error("Quote text is required");
			return;
		}
		setPublishBusy(true);
		try {
			const payload = buildStaffPublishPayload();
			const res = await api.api.quotes.staff.post(payload);
			if (res.error) {
				toast.error(
					errorMessage(
						res.error.value,
						"Couldn't publish quote — open the title detail once if it is not cached",
					),
				);
				return;
			}
			toast.success("Quote published to catalog");
			setPublishForm(EMPTY_PUBLISH_FORM);
		} catch (err) {
			const message = err instanceof Error ? err.message : "Publish failed";
			toast.error(message);
		} finally {
			setPublishBusy(false);
		}
	}

	const publishPreviewHref = publishListingHref(publishForm);

	const queueDetail = selectedSubmission ? (
		<div className={STAFF_DETAIL_CARD_CLASSNAME}>
			<div className="space-y-1">
				<p className="font-medium text-sm">Quote</p>
				<p className="text-pretty text-sm leading-relaxed">
					{selectedSubmission.body}
				</p>
				{selectedSubmission.speaker ? (
					<p className="text-muted-foreground text-sm">
						— {selectedSubmission.speaker}
						{selectedSubmission.timestampLabel
							? ` · ${selectedSubmission.timestampLabel}`
							: null}
					</p>
				) : null}
			</div>

			<div className="space-y-1 text-sm">
				<p>
					<span className="text-muted-foreground">Title:</span>{" "}
					{selectedSubmission.listingTitle ?? "Unknown"}
				</p>
				<p>
					<span className="text-muted-foreground">Submitter:</span>{" "}
					{formatSubmitter(selectedSubmission)}
				</p>
			</div>

			{(() => {
				const href = submissionListingHref(selectedSubmission);
				return href ? (
					<Link
						href={href}
						className="inline-block text-muted-foreground text-sm transition-colors [@media(hover:hover)]:hover:text-foreground"
						target="_blank"
						rel="noopener noreferrer"
					>
						Open Quotes tab
					</Link>
				) : null;
			})()}

			<div className="flex flex-col gap-2">
				<Label htmlFor={`${fieldIdBase}-reject-note`}>
					Reject note (optional)
				</Label>
				<Textarea
					className={STAFF_FIELD_CLASSNAME}
					id={`${fieldIdBase}-reject-note`}
					value={rejectNote}
					onChange={(event) => setRejectNote(event.target.value)}
					rows={3}
					placeholder="Why this quote was not added…"
				/>
			</div>

			<div className="flex flex-wrap items-center gap-2 pt-1">
				<Button
					className={STAFF_BUTTON_CLASSNAME}
					type="button"
					disabled={queueBusy}
					onClick={() => void approveSelected()}
				>
					Approve
				</Button>
				<Button
					className={STAFF_BUTTON_CLASSNAME}
					type="button"
					variant="secondary"
					disabled={queueBusy}
					onClick={() => void rejectSelected()}
				>
					Reject
				</Button>
			</div>
		</div>
	) : null;

	const publishFormNode = (
		<form
			className={STAFF_DETAIL_CARD_CLASSNAME}
			onSubmit={(event) => {
				event.preventDefault();
				void publishStaffQuote();
			}}
		>
			<div className="flex flex-col gap-2">
				<p className="font-medium text-sm">Media</p>
				<SegmentedPillToolbar
					layoutId="staff-quotes-media"
					aria-label="Quote listing kind"
					value={publishForm.kind}
					onChange={(kind) =>
						setPublishForm((prev) => ({
							...prev,
							kind,
							seasonNumber: kind === "movie" ? null : prev.seasonNumber,
							episodeNumber: kind === "movie" ? null : prev.episodeNumber,
						}))
					}
					options={[
						{ id: "movie", label: "Film" },
						{ id: "tv", label: "Show" },
					]}
				/>
			</div>

			{publishForm.kind === "movie" ? (
				<div className="flex flex-col gap-2">
					<Label htmlFor={`${fieldIdBase}-movie-id`}>TMDb movie id</Label>
					<Input
						className={STAFF_FIELD_CLASSNAME}
						id={`${fieldIdBase}-movie-id`}
						inputMode="numeric"
						value={publishForm.movieId}
						onChange={(event) =>
							setPublishForm((prev) => ({
								...prev,
								movieId: event.target.value,
							}))
						}
						placeholder="550"
						required
					/>
				</div>
			) : (
				<>
					<div className="flex flex-col gap-2">
						<Label htmlFor={`${fieldIdBase}-tv-id`}>TMDb TV id</Label>
						<Input
							className={STAFF_FIELD_CLASSNAME}
							id={`${fieldIdBase}-tv-id`}
							inputMode="numeric"
							value={publishForm.tvId}
							onChange={(event) =>
								setPublishForm((prev) => ({
									...prev,
									tvId: event.target.value,
									seasonNumber: null,
									episodeNumber: null,
								}))
							}
							placeholder="1399"
							required
						/>
					</div>
					{publishForm.tvId.trim() &&
					Number.isFinite(Number.parseInt(publishForm.tvId, 10)) ? (
						<QuoteTvEpisodePicker
							tvId={Number.parseInt(publishForm.tvId, 10)}
							seasonNumber={publishForm.seasonNumber}
							episodeNumber={publishForm.episodeNumber}
							onSeasonChange={(season) =>
								setPublishForm((prev) => ({
									...prev,
									seasonNumber: season,
									episodeNumber: null,
								}))
							}
							onEpisodeChange={(episode) =>
								setPublishForm((prev) => ({
									...prev,
									episodeNumber: episode,
								}))
							}
							layout="sheet"
						/>
					) : null}
				</>
			)}

			<div className="flex flex-col gap-2">
				<Label htmlFor={`${fieldIdBase}-quote-body`}>Quote</Label>
				<Textarea
					className={STAFF_FIELD_CLASSNAME}
					id={`${fieldIdBase}-quote-body`}
					value={publishForm.body}
					onChange={(event) =>
						setPublishForm((prev) => ({
							...prev,
							body: event.target.value,
						}))
					}
					rows={4}
					maxLength={500}
					placeholder="The line patrons will see on the Quotes tab…"
					required
				/>
			</div>

			<div className="grid gap-4 sm:grid-cols-2">
				<div className="flex flex-col gap-2">
					<Label htmlFor={`${fieldIdBase}-speaker`}>Speaker (optional)</Label>
					<Input
						className={STAFF_FIELD_CLASSNAME}
						id={`${fieldIdBase}-speaker`}
						value={publishForm.speaker}
						onChange={(event) =>
							setPublishForm((prev) => ({
								...prev,
								speaker: event.target.value,
							}))
						}
						maxLength={120}
						placeholder="Character or person"
					/>
				</div>
				<div className="flex flex-col gap-2">
					<Label htmlFor={`${fieldIdBase}-timestamp`}>
						Timestamp (optional)
					</Label>
					<Input
						className={STAFF_FIELD_CLASSNAME}
						id={`${fieldIdBase}-timestamp`}
						value={publishForm.timestamp}
						onChange={(event) =>
							setPublishForm((prev) => ({
								...prev,
								timestamp: event.target.value,
							}))
						}
						placeholder="1:02:03 or 13:54"
					/>
				</div>
			</div>

			<div className="flex flex-wrap items-center gap-2 pt-1">
				<Button
					type="submit"
					className={STAFF_BUTTON_CLASSNAME}
					disabled={publishBusy}
				>
					Publish to catalog
				</Button>
				{publishForm.kind === "movie" &&
				publishForm.movieId.trim() &&
				Number.isFinite(Number.parseInt(publishForm.movieId, 10)) ? (
					<Button
						className={STAFF_BUTTON_CLASSNAME}
						type="button"
						variant="secondary"
						disabled={publishBusy || importBusy}
						onClick={() => void importCatalogForMovie()}
					>
						{importBusy ? "Importing…" : "Import from provider"}
					</Button>
				) : null}
				{publishPreviewHref ? (
					<Link
						href={publishPreviewHref}
						className="text-muted-foreground text-sm transition-colors [@media(hover:hover)]:hover:text-foreground"
						target="_blank"
						rel="noopener noreferrer"
					>
						Preview Quotes tab
					</Link>
				) : null}
			</div>
		</form>
	);

	return (
		<>
			<StaffToolbarRow
				start={
					<StaffSmallFilter
						aria-label="Quotes mode"
						value={mode}
						options={MODE_OPTIONS}
						onChange={setMode}
					/>
				}
				end={
					mode === "queue" && submissions.length > 0 ? (
						<span className="text-muted-foreground tabular-nums">
							{submissions.length} pending
						</span>
					) : null
				}
			/>
			{mode === "publish" ? (
				<div className="px-1 pb-6">{publishFormNode}</div>
			) : (
				<StaffTable template={QUEUE_TEMPLATE} columns={QUEUE_COLUMNS}>
					{loadingQueue ? <StaffTableNote>Loading…</StaffTableNote> : null}
					{!loadingQueue && submissions.length === 0 ? (
						<StaffTableNote>No pending submissions.</StaffTableNote>
					) : null}
					{submissions.map((row) => (
						<StaffTableRow
							key={row.id}
							columns={QUEUE_COLUMNS}
							isSelected={row.id === selectedId}
							onSelect={() => {
								setSelectedId((prev) => (prev === row.id ? null : row.id));
								setRejectNote("");
							}}
							cells={[
								`\u201c${row.body}\u201d`,
								row.listingTitle ?? "Unknown title",
								formatSubmitter(row),
								formatSubmitted(row.createdAt),
							]}
						>
							{row.id === selectedId ? queueDetail : null}
						</StaffTableRow>
					))}
				</StaffTable>
			)}
		</>
	);
}
