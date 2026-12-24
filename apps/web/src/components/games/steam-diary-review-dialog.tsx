"use client";

import { Button } from "@still/ui/components/button";
import { CheckGlyph12 } from "@still/ui/icons/nucleo-ui/CheckGlyph12";
import { Loader4Glyph18 } from "@still/ui/icons/nucleo-ui/Loader4Glyph18";
import { cn } from "@still/ui/lib/utils";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import {
	PricingFaqMinusIcon,
	PricingFaqPlusIcon,
} from "@/components/pricing/pricing-faq-icons";
import type { ContentVisibility } from "@/components/review/visibility-select";
import { ModalSheetScrollScrims } from "@/components/ui/modal-sheet-scroll-scrims";
import {
	type SegmentedPillOption,
	SegmentedPillToolbar,
} from "@/components/ui/segmented-pill-toolbar";
import {
	StillPopoverSelect,
	type StillPopoverSelectOption,
} from "@/components/ui/still-popover-select";
import {
	APP_MODAL_OVERLAY_CLASS,
	APP_MODAL_POPOVER_POSITIONER_CLASS,
} from "@/lib/app-modal-layer";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { errorCopy } from "@/lib/error-copy";
import { igdbPosterDisplayUrl } from "@/lib/igdb-image-url";
import { useOverlayRoot } from "@/lib/overlay-root";
import {
	fetchSteamDiaryCandidates,
	postSteamDiaryImport,
	type SteamDiaryCandidate,
	type SteamDiaryStatus,
} from "@/lib/steam-diary-client";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";
import { toast } from "@/lib/toast";
import { useSheetScrollFades } from "@/lib/use-sheet-scroll-fades";

const PANEL_EASE = [0.165, 0.84, 0.44, 1] as const;

const STATUS_OPTIONS: readonly SegmentedPillOption<SteamDiaryStatus>[] = [
	{ id: "playing", label: "Playing" },
	{ id: "finished", label: "Finished" },
	{ id: "dropped", label: "Dropped" },
];

/** Short labels so the footer pill stays compact. */
const VISIBILITY_OPTIONS: StillPopoverSelectOption[] = [
	{ value: "private", label: "Only me" },
	{ value: "friends", label: "Friends" },
	{ value: "followers", label: "Followers" },
	{ value: "public", label: "Everyone" },
];

/** Card order and copy — grouped by Sense's guess, not the edited value. */
const GROUPS: readonly {
	status: SteamDiaryStatus;
	title: string;
	hint: string;
}[] = [
	{
		status: "finished",
		title: "Finished",
		hint: "Played past the main story's length",
	},
	{
		status: "playing",
		title: "Still playing",
		hint: "Played recently, or too early to call",
	},
	{
		status: "dropped",
		title: "Dropped",
		hint: "Not opened for months, short of the ending",
	},
];

type RowChoice = { include: boolean; status: SteamDiaryStatus };

function formatHours(hours: number): string {
	return `${hours.toLocaleString(undefined, { maximumFractionDigits: 1 })} h`;
}

function lastPlayedLabel(iso: string | null): string | null {
	if (!iso) return null;
	try {
		return new Intl.DateTimeFormat(undefined, {
			month: "short",
			day: "numeric",
			year: "numeric",
		}).format(new Date(iso));
	} catch {
		return null;
	}
}

function plural(count: number, one: string, many: string): string {
	return `${count} ${count === 1 ? one : many}`;
}

/**
 * Review played Steam games before they become diary logs. Every game starts
 * checked with Sense's guessed status; unchecked games are remembered as skipped
 * so they are not asked about again (unless they later read as finished).
 */
export function SteamDiaryReviewDialog({
	open,
	onClose,
	onDone,
}: {
	open: boolean;
	onClose: () => void;
	/** After a save, with what the server wrote. */
	onDone?: (result: { imported: number; skipped: number }) => void;
}) {
	const reduceMotion = useReducedMotion();
	const router = useRouter();
	const titleId = useId();
	const visibilityId = useId();
	const scrollRef = useRef<HTMLDivElement | null>(null);
	// Opened from Settings, this has to sit inside that dialog, not under it.
	const overlayRoot = useOverlayRoot();
	const [candidates, setCandidates] = useState<SteamDiaryCandidate[] | null>(
		null,
	);
	const [loadError, setLoadError] = useState(false);
	const [choices, setChoices] = useState<Record<number, RowChoice>>({});
	const [visibility, setVisibility] = useState<ContentVisibility>("private");
	const [saving, setSaving] = useState(false);

	const rows = candidates ?? [];
	const hasRows = rows.length > 0;
	const { showHeaderFade, showFooterFade } = useSheetScrollFades(
		scrollRef,
		open && hasRows,
		String(rows.length),
	);

	useEffect(() => {
		if (!open) return;
		let cancelled = false;
		setCandidates(null);
		setLoadError(false);
		fetchSteamDiaryCandidates()
			.then((next) => {
				if (cancelled) return;
				setCandidates(next);
				setChoices(
					Object.fromEntries(
						next.map((row) => [
							row.igdbId,
							{ include: true, status: row.suggestedStatus },
						]),
					),
				);
			})
			.catch(() => {
				if (!cancelled) setLoadError(true);
			});
		return () => {
			cancelled = true;
		};
	}, [open]);

	useEffect(() => {
		if (!open) return;
		const prev = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		return () => {
			document.body.style.overflow = prev;
		};
	}, [open]);

	const handleKey = useCallback(
		(event: KeyboardEvent) => {
			if (event.key === "Escape" && !saving) onClose();
		},
		[saving, onClose],
	);

	useEffect(() => {
		if (!open) return;
		window.addEventListener("keydown", handleKey);
		return () => window.removeEventListener("keydown", handleKey);
	}, [open, handleKey]);

	const grouped = useMemo(
		() =>
			GROUPS.map((group) => ({
				...group,
				rows: rows.filter((row) => row.suggestedStatus === group.status),
			})).filter((group) => group.rows.length > 0),
		[rows],
	);

	const includedCount = rows.filter(
		(row) => choices[row.igdbId]?.include,
	).length;
	const totalHours = rows.reduce((sum, row) => sum + row.hours, 0);

	const setRowChoice = (igdbId: number, next: RowChoice) => {
		setChoices((prev) => ({ ...prev, [igdbId]: next }));
	};

	const setIncluded = (ids: readonly number[], include: boolean) => {
		setChoices((prev) => {
			const next = { ...prev };
			for (const id of ids) {
				const current = prev[id];
				if (current) next[id] = { ...current, include };
			}
			return next;
		});
	};

	const save = async (mode: "import" | "skipAll") => {
		if (!hasRows) return;
		setSaving(true);
		try {
			const items =
				mode === "import"
					? rows
							.filter((row) => choices[row.igdbId]?.include)
							.map((row) => ({
								igdbId: row.igdbId,
								status: choices[row.igdbId]?.status ?? row.suggestedStatus,
							}))
					: [];
			const kept = new Set(items.map((item) => item.igdbId));
			const skipIgdbIds = rows
				.map((row) => row.igdbId)
				.filter((id) => !kept.has(id));
			const result = await postSteamDiaryImport({
				visibility,
				items,
				skipIgdbIds,
			});
			toast.success(
				result.imported > 0
					? `${plural(result.imported, "game", "games")} added to your diary`
					: "Got it — we won't ask about these again",
			);
			if (result.failed > 0) {
				toast.error(
					`${plural(result.failed, "game", "games")} could not be added`,
				);
			}
			onDone?.({ imported: result.imported, skipped: result.skipped });
			router.refresh();
			onClose();
		} catch (error) {
			toast.error(errorCopy(error, "Couldn't add these games"));
		} finally {
			setSaving(false);
		}
	};

	const backdropTransition = reduceMotion
		? { duration: 0 }
		: { duration: 0.18, ease: "easeOut" as const };
	const panelTransition = reduceMotion
		? { duration: 0 }
		: { duration: 0.24, ease: PANEL_EASE };

	if (!overlayRoot) return null;

	let content: ReactNode;
	if (loadError) {
		content = (
			<CenteredNote>
				Couldn't load your Steam games. Try again in a moment.
			</CenteredNote>
		);
	} else if (candidates == null) {
		content = (
			<div className="flex justify-center py-16">
				<Loader4Glyph18
					className="size-5 animate-spin text-muted-foreground"
					aria-label="Loading your Steam games"
				/>
			</div>
		);
	} else if (!hasRows) {
		content = (
			<CenteredNote>
				You're all caught up — no new Steam games to add.
			</CenteredNote>
		);
	} else {
		content = (
			// Finished + Still playing side by side; Dropped (or a lone group) spans below.
			<div className="grid items-start gap-4 lg:grid-cols-2">
				{grouped.map((group) => (
					<SteamDiaryGroupCard
						key={group.status}
						wide={
							group.status === "dropped" ||
							grouped.filter((g) => g.status !== "dropped").length === 1
						}
						headingId={`${titleId}-${group.status}`}
						title={group.title}
						hint={group.hint}
						rows={group.rows}
						choices={choices}
						disabled={saving}
						onToggleAll={setIncluded}
						onRowChange={setRowChoice}
					/>
				))}
			</div>
		);
	}

	const portal = (
		<AnimatePresence>
			{open ? (
				<motion.div
					key="steam-diary-review-overlay"
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					exit={{ opacity: 0 }}
					transition={backdropTransition}
					className={APP_MODAL_OVERLAY_CLASS}
					onClick={saving ? undefined : onClose}
				>
					<motion.div
						role="dialog"
						aria-modal="true"
						aria-labelledby={titleId}
						initial={{ opacity: 0, y: 18, scale: 0.985 }}
						animate={{ opacity: 1, y: 0, scale: 1 }}
						exit={{ opacity: 0, y: 12, scale: 0.985 }}
						transition={panelTransition}
						onClick={(event) => event.stopPropagation()}
						className={cn(
							"relative flex w-full max-w-5xl flex-col overflow-hidden rounded-t-[2rem] bg-card text-foreground shadow-mobbin-xl md:rounded-[2.5rem]",
							hasRows ? "h-[min(92svh,1000px)]" : "max-h-[92svh]",
						)}
					>
						<div className="relative min-h-0 flex-1">
							<div
								ref={scrollRef}
								data-lenis-prevent
								className={cn(
									"modal-sheet-scroll h-full overflow-y-auto overscroll-contain px-4 [-ms-overflow-style:none] [scrollbar-width:none] sm:px-10 lg:px-14 [&::-webkit-scrollbar]:hidden",
									// Room for the floating footer to sit over the fade.
									hasRows ? "pb-60 sm:pb-44" : "pb-12",
								)}
							>
								<header className="px-2 pt-10 pb-8 text-center sm:pt-14 sm:pb-10">
									<span className="inline-flex items-center rounded-full bg-background px-3.5 py-1.5 font-medium text-muted-foreground text-xs">
										From your Steam library
									</span>
									<h2
										id={titleId}
										className="mx-auto mt-5 max-w-2xl text-balance font-semibold text-3xl tracking-tight sm:text-[2.75rem] sm:leading-[1.05]"
									>
										Add your Steam games to your diary
									</h2>
									{hasRows ? (
										<p className="mx-auto mt-4 max-w-lg text-balance text-muted-foreground text-sm leading-relaxed sm:text-base">
											{plural(rows.length, "game", "games")} ·{" "}
											{formatHours(totalHours)} played. Sense guessed each
											status from your playtime — change any that are wrong.
										</p>
									) : null}
								</header>
								{content}
								{hasRows ? (
									<p className="mx-auto mt-8 max-w-md text-balance text-center text-muted-foreground text-xs leading-relaxed">
										Unchecked games are remembered and won't be suggested again
										— unless you later play one past its ending.
									</p>
								) : null}
							</div>
							{hasRows ? (
								<ModalSheetScrollScrims
									showHeaderFade={showHeaderFade}
									showFooterFade={false}
								/>
							) : null}
						</div>

						{hasRows ? (
							/* Footer fade — sized to the floating footer so content fades out under it. */
							<div
								aria-hidden
								className={cn(
									"modal-sheet-scroll-fade pointer-events-none absolute inset-x-0 bottom-0 z-10 h-60 bg-linear-to-t from-45% from-card via-card/85 to-transparent transition-opacity duration-200 motion-reduce:transition-none sm:h-44",
									showFooterFade ? "opacity-100" : "opacity-0",
								)}
							/>
						) : null}

						{hasRows ? (
							<footer className="absolute inset-x-4 bottom-5 z-20 flex flex-col gap-3 sm:inset-x-12 sm:bottom-8 sm:flex-row sm:items-center sm:justify-between lg:inset-x-16">
								<div className="flex w-fit items-center gap-3 rounded-full bg-background py-1 pr-1 pl-4">
									<label
										htmlFor={visibilityId}
										className="text-foreground/80 text-sm"
									>
										Visible to
									</label>
									<StillPopoverSelect
										id={visibilityId}
										value={visibility}
										onChange={(next) =>
											setVisibility(next as ContentVisibility)
										}
										options={VISIBILITY_OPTIONS}
										placeholder="Only me"
										listAriaLabel="Who can see these logs"
										disabled={saving}
										popoverSide="top"
										surface="card"
										popoverPositionerClassName={
											APP_MODAL_POPOVER_POSITIONER_CLASS
										}
										wrapperClassName="min-h-9 w-auto"
										triggerClassName="h-9 w-auto gap-1 rounded-full bg-card px-3 font-medium text-sm [@media(hover:hover)]:hover:bg-card/80"
										contentClassName="w-44"
									/>
								</div>
								<div className="flex gap-2">
									<Button
										type="button"
										variant="ghost"
										size="pill"
										disabled={saving}
										className={cn(
											"h-auto min-h-12 flex-1 bg-background px-6 py-3 sm:flex-none",
											DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
										)}
										onClick={() => void save("skipAll")}
									>
										Skip all
									</Button>
									<Button
										type="button"
										variant="default"
										size="pill"
										disabled={saving || includedCount === 0}
										className="h-auto min-h-12 flex-1 whitespace-nowrap bg-foreground px-7 py-3 text-background hover:bg-foreground/90 sm:flex-none"
										onClick={() => void save("import")}
									>
										{saving ? (
											<Loader4Glyph18
												className="size-4 animate-spin"
												aria-hidden
											/>
										) : null}
										{includedCount === 0
											? "Nothing checked"
											: `Add ${includedCount} to diary`}
									</Button>
								</div>
							</footer>
						) : null}
					</motion.div>
				</motion.div>
			) : null}
		</AnimatePresence>
	);

	return createPortal(portal, overlayRoot);
}

function CenteredNote({ children }: { children: ReactNode }) {
	return (
		<p className="mx-auto max-w-sm text-balance px-6 py-14 text-center text-muted-foreground text-sm">
			{children}
		</p>
	);
}

/** One status group — a raised card like a plan card; collapses like a pricing FAQ row. */
function SteamDiaryGroupCard({
	wide,
	headingId,
	title,
	hint,
	rows,
	choices,
	disabled,
	onToggleAll,
	onRowChange,
}: {
	/** Spans both columns, with its games in two columns inside. */
	wide: boolean;
	headingId: string;
	title: string;
	hint: string;
	rows: readonly SteamDiaryCandidate[];
	choices: Record<number, RowChoice>;
	disabled: boolean;
	onToggleAll: (ids: readonly number[], include: boolean) => void;
	onRowChange: (igdbId: number, next: RowChoice) => void;
}) {
	const [open, setOpen] = useState(true);
	const panelId = useId();
	const ids = rows.map((row) => row.igdbId);
	const allOn = ids.every((id) => choices[id]?.include);
	const checkedCount = ids.filter((id) => choices[id]?.include).length;
	const hours = rows.reduce((sum, row) => sum + row.hours, 0);

	return (
		<section
			aria-labelledby={headingId}
			className={cn(
				"flex flex-col rounded-[2rem] bg-background",
				wide && "lg:col-span-2",
			)}
		>
			<button
				type="button"
				aria-expanded={open}
				aria-controls={panelId}
				onClick={() => setOpen((prev) => !prev)}
				className="group flex w-full select-none items-start justify-between gap-4 rounded-t-[2rem] px-5 pt-5 text-start focus-visible:outline-2 focus-visible:outline-foreground focus-visible:outline-offset-2 sm:px-6 sm:pt-6"
			>
				<span className="min-w-0">
					<span className="flex items-center gap-2">
						<span
							id={headingId}
							className="font-semibold text-foreground text-xl tracking-tight"
						>
							{title}
						</span>
						<span className="rounded-full bg-card px-2.5 py-0.5 font-semibold text-foreground text-xs tabular-nums">
							{rows.length}
						</span>
					</span>
					<span className="mt-1 block text-muted-foreground text-sm">
						{hint}
					</span>
				</span>
				{/* Plus ↔ minus — same icon swap as the pricing FAQ. */}
				<span
					className="t-icon-swap grid size-10 shrink-0 place-items-center rounded-full bg-card text-foreground"
					data-state={open ? "b" : "a"}
					aria-hidden
				>
					<span className="t-icon" data-icon="a">
						<PricingFaqPlusIcon />
					</span>
					<span className="t-icon" data-icon="b">
						<PricingFaqMinusIcon />
					</span>
				</span>
			</button>
			{/* Hours and Check all share one line when there is room. */}
			<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 pt-4 pb-5 sm:px-6 sm:pb-6">
				<div className="flex items-center gap-2.5">
					<span className="font-semibold text-3xl tabular-nums leading-none tracking-tight">
						{formatHours(hours)}
					</span>
					<span className="text-muted-foreground text-xs leading-tight">
						played
						<br />
						{checkedCount} of {rows.length} checked
					</span>
				</div>
				<Button
					type="button"
					variant="ghost"
					size="pill"
					disabled={disabled}
					onClick={() => onToggleAll(ids, !allOn)}
					className="h-auto min-h-10 shrink-0 bg-card px-5 py-2 font-medium hover:bg-card/80"
				>
					{allOn ? "Uncheck all" : "Check all"}
				</Button>
			</div>
			{/* 0fr ↔ 1fr row tween — opens to the real content height, no measuring. */}
			<div
				id={panelId}
				aria-hidden={!open}
				inert={!open}
				className={cn(
					"grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.45,0,0.55,1)] motion-reduce:transition-none",
					open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
				)}
			>
				<div className="min-h-0 overflow-hidden px-5 sm:px-6">
					<ul
						className={cn(
							"flex flex-col pb-5 sm:pb-6",
							wide && "lg:grid lg:grid-cols-2 lg:gap-x-8",
						)}
					>
						{rows.map((row) => (
							<SteamDiaryRow
								key={row.igdbId}
								row={row}
								choice={
									choices[row.igdbId] ?? {
										include: true,
										status: row.suggestedStatus,
									}
								}
								disabled={disabled}
								onChange={(next) => onRowChange(row.igdbId, next)}
							/>
						))}
					</ul>
				</div>
			</div>
		</section>
	);
}

function SteamDiaryRow({
	row,
	choice,
	disabled,
	onChange,
}: {
	row: SteamDiaryCandidate;
	choice: RowChoice;
	disabled: boolean;
	onChange: (next: RowChoice) => void;
}) {
	const checkboxId = useId();
	const lastPlayed = lastPlayedLabel(row.lastPlayedAt);
	const edited = choice.status !== row.suggestedStatus;
	return (
		<li className="flex flex-col gap-2.5 py-3">
			<label
				htmlFor={checkboxId}
				className="flex min-w-0 cursor-pointer items-center gap-3"
			>
				<input
					id={checkboxId}
					type="checkbox"
					className="peer sr-only"
					checked={choice.include}
					onChange={(event) =>
						onChange({ ...choice, include: event.target.checked })
					}
				/>
				<span
					aria-hidden
					className={cn(
						"flex size-5 shrink-0 items-center justify-center rounded-full transition-colors duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-foreground peer-focus-visible:outline-offset-2",
						choice.include
							? "bg-foreground text-background"
							: "bg-card text-transparent",
					)}
				>
					<CheckGlyph12 className="size-3" />
				</span>
				<span
					className={cn(
						"relative aspect-2/3 w-10 shrink-0 overflow-hidden rounded-lg bg-card transition-[filter,opacity] duration-200",
						!choice.include && "opacity-50 grayscale",
					)}
				>
					{row.coverUrl ? (
						<Image
							src={tmdbCorsSrc(igdbPosterDisplayUrl(row.coverUrl))}
							crossOrigin={tmdbCrossOrigin(igdbPosterDisplayUrl(row.coverUrl))}
							alt=""
							fill
							className="object-cover"
							sizes="40px"
							unoptimized
						/>
					) : null}
				</span>
				<span
					className={cn(
						"min-w-0 flex-1 transition-opacity duration-200",
						!choice.include && "opacity-50",
					)}
				>
					<span className="line-clamp-2 text-pretty font-medium text-foreground text-sm leading-snug">
						{row.title}
					</span>
					<span className="mt-0.5 block text-muted-foreground text-xs">
						<span className="font-medium text-foreground/80 tabular-nums">
							{formatHours(row.hours)}
						</span>
						{lastPlayed ? ` · ${lastPlayed}` : null}
					</span>
				</span>
			</label>
			<div
				className={cn(
					"flex items-center gap-2 pl-8 transition-opacity duration-200",
					!choice.include && "pointer-events-none opacity-40",
				)}
			>
				<SegmentedPillToolbar
					layoutId={`steam-diary-status-${row.igdbId}`}
					aria-label={`Status for ${row.title}`}
					value={choice.status}
					disabled={!choice.include || disabled}
					compact
					className="bg-card"
					indicatorClassName="bg-background"
					options={STATUS_OPTIONS}
					onChange={(status) => onChange({ ...choice, status })}
				/>
				{edited ? (
					<button
						type="button"
						className="shrink-0 text-muted-foreground text-xs hover:text-foreground"
						onClick={() => onChange({ ...choice, status: row.suggestedStatus })}
					>
						Undo
					</button>
				) : null}
			</div>
		</li>
	);
}
