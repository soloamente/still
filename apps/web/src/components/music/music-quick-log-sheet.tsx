"use client";

import { Button } from "@still/ui/components/button";
import { Label } from "@still/ui/components/label";
import { Textarea } from "@still/ui/components/textarea";
import { Loader4Glyph18 } from "@still/ui/icons/nucleo-ui/Loader4Glyph18";
import { XmarkGlyph18 } from "@still/ui/icons/nucleo-ui/XmarkGlyph18";
import { cn } from "@still/ui/lib/utils";
import { AnimatePresence, motion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { create } from "zustand";

import { LogRatingHeroSlider } from "@/components/log/log-rating-hero-slider";
import { QuickLogRatingMetaRow } from "@/components/log/quick-log-rating-meta-row";
import { DetailMotionButtonWrap } from "@/components/movie/detail-motion-pressable";
import { DetailVaulSheet } from "@/components/movie/detail-vaul-sheet";
import { AlbumSleeve } from "@/components/music/album-sleeve";
import { LibraryNote } from "@/components/music/library-mark";
import {
	type ContentVisibility,
	VisibilitySelect,
} from "@/components/review/visibility-select";
import {
	getAppMobileVaulServerSnapshot,
	getAppMobileVaulSnapshot,
	subscribeAppMobileVaul,
} from "@/lib/app-mobile-vaul";
import {
	APP_MODAL_POPOVER_POSITIONER_CLASS,
	MODAL_SHEET_SCROLL_CLASS,
} from "@/lib/app-modal-layer";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { logRatingToDisplay, logRatingToStored } from "@/lib/log-rating";
import { formatTodayYmd, isValidYmd } from "@/lib/log-watched-date";
import { mirrorFavorite } from "@/lib/music/cider";
import {
	clearSyncedFavorite,
	deleteMusicLog,
	type MusicLogPatch,
	MusicRequestError,
	type MusicTarget,
	saveMusicLog,
} from "@/lib/music/music-client";
import { musicCoverUrl } from "@/lib/music/music-cover";
import { FORMAT_LABELS, isOwned } from "@/lib/music/music-format";
import type {
	MusicLog,
	MusicLogFormat,
	SyncedState,
} from "@/lib/music/music-types";
import { shouldRefreshRouteAfterMutation } from "@/lib/router-refresh-after-mutation";
import { toast } from "@/lib/toast";
import { useLatestFormRun } from "@/lib/use-latest-form-run";

/** Where the thumb rests before a score is chosen. */
const RESTING_SCORE = 7;
const NOTE_MAX = 2000;

export type MusicQuickLogArgs = {
	target: MusicTarget;
	title: string;
	artistName: string;
	coverUrl: string | null;
	log: MusicLog | null;
	/** What a connected service already has. */
	synced?: SyncedState;
	/** 0-10. */
	averageRating?: number | null;
	/** The saved log, or null once it is removed. */
	onChange?: (log: MusicLog | null) => void;
};

export const useMusicQuickLog = create<{
	args: MusicQuickLogArgs | null;
	open: (args: MusicQuickLogArgs) => void;
	close: () => void;
}>((set) => ({
	args: null,
	open: (args) => set({ args }),
	close: () => set({ args: null }),
}));

const FORMAT_ENTRIES = Object.entries(FORMAT_LABELS) as [
	MusicLogFormat,
	string,
][];

function toLocalYmd(iso: string | undefined): string {
	const date = iso ? new Date(iso) : null;
	if (!date || Number.isNaN(date.getTime())) return formatTodayYmd();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${date.getFullYear()}-${month}-${day}`;
}

function toPatch(log: MusicLog): MusicLogPatch {
	const { id: _id, status, ...rest } = log;
	return status ? { ...rest, status } : rest;
}

function removeLog(
	args: MusicQuickLogArgs,
	log: MusicLog,
	refresh: () => void,
) {
	return deleteMusicLog(log.id).then(() => {
		args.onChange?.(null);
		refresh();
		toast.undoable("Removed from your diary", {
			art: {
				title: args.title,
				posterUrl: musicCoverUrl(args.coverUrl, 250),
			},
			isRemoval: true,
			undone: "Back in your diary",
			undo: async () => {
				args.onChange?.(await saveMusicLog(args.target, toPatch(log)));
				refresh();
			},
		});
	});
}

function MusicQuickLogBody({
	args,
	onClose,
}: {
	args: MusicQuickLogArgs;
	onClose: () => void;
}) {
	const router = useRouter();
	const pathname = usePathname();
	const { log } = args;
	const isAlbum = "albumId" in args.target;
	const [isDropped, setIsDropped] = useState(log?.status === "shelved");
	const [rating, setRating] = useState(
		log?.rating == null ? null : logRatingToDisplay(log.rating),
	);
	const [format, setFormat] = useState(log?.format ?? null);
	const [isLiked, setIsLiked] = useState(
		log?.liked || Boolean(args.synced?.isFavorite),
	);
	const [note, setNote] = useState(log?.note ?? "");
	const [date, setDate] = useState(() => toLocalYmd(log?.listenedAt));
	/** Null keeps the default from Settings. */
	const [visibility, setVisibility] = useState<ContentVisibility | null>(
		log?.visibility ?? null,
	);
	const [busy, setBusy] = useState<"save" | "remove" | null>(null);
	const latestSubmit = useLatestFormRun(args, submit);

	const refresh = () => {
		if (shouldRefreshRouteAfterMutation(pathname)) router.refresh();
	};

	async function submit() {
		if (!isValidYmd(date)) return;
		setBusy("save");
		try {
			const saved = await saveMusicLog(args.target, {
				...(isAlbum
					? { status: isDropped ? ("shelved" as const) : ("listened" as const) }
					: {}),
				rating: rating == null ? null : logRatingToStored(rating),
				format,
				liked: isLiked,
				note: note.trim() || null,
				...(visibility ? { visibility } : {}),
				listenedAt: new Date(`${date}T12:00:00`).toISOString(),
			});
			if ("songId" in args.target && args.synced?.isFavorite && !isLiked) {
				await clearSyncedFavorite(args.target.songId);
			}
			args.onChange?.(saved);
			if (!isAlbum && isLiked !== (log?.liked ?? false)) {
				void mirrorFavorite(args, isLiked);
			}
			refresh();
			toast.success(log ? "Diary updated" : "Added to your diary", {
				art: {
					title: args.title,
					posterUrl: musicCoverUrl(args.coverUrl, 250),
				},
				score: rating,
			});
			// A retry can land after this sheet has closed.
			if (latestSubmit(args)) onClose();
		} catch (error) {
			if (error instanceof MusicRequestError && error.status === 403) {
				toast.error("Confirm your email to post publicly, or choose Private.");
			} else {
				toast.failed("Couldn't save this to your diary", () =>
					(latestSubmit(args) ?? submit)(),
				);
			}
		} finally {
			setBusy(null);
		}
	}

	async function remove() {
		if (!log) return;
		setBusy("remove");
		try {
			await removeLog(args, log, refresh);
			onClose();
		} catch {
			toast.failed("Couldn't remove this from your diary", remove);
			setBusy(null);
		}
	}

	return (
		<div className="relative flex max-h-[min(92svh,760px)] flex-col overflow-hidden rounded-t-[2rem] bg-card px-6 pt-6 pb-24 md:rounded-[2rem] md:px-8 md:pt-8">
			<button
				type="button"
				className={cn(
					"absolute top-4 right-4 z-20 flex size-10 items-center justify-center rounded-full bg-background text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-foreground",
					DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
				)}
				aria-label="Close"
				onClick={onClose}
			>
				<XmarkGlyph18 className="size-4" aria-hidden />
			</button>
			<div className={MODAL_SHEET_SCROLL_CLASS}>
				<div className="flex flex-col items-center pb-6">
					<AlbumSleeve
						coverUrl={args.coverUrl}
						size={250}
						record="out"
						priority
						className="mb-4 w-28 -translate-x-[17%]"
					/>
					<h2
						id="music-quick-log-title"
						className="text-balance text-center font-semibold text-foreground text-xl"
					>
						{args.title}
					</h2>
					<p className="mt-1 text-center text-muted-foreground text-sm">
						{args.artistName}
					</p>
					{args.synced?.libraryOn ? <LibraryNote /> : null}
				</div>

				<div className="mb-5 rounded-[1.75rem] bg-background p-3">
					{isAlbum ? (
						<div className="mb-4 flex justify-center">
							<button
								type="button"
								aria-pressed={isDropped}
								onClick={() => setIsDropped((dropped) => !dropped)}
								className={cn(
									"min-h-11 cursor-pointer rounded-full px-4 font-medium text-sm outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-foreground",
									isDropped
										? "bg-foreground text-background"
										: "bg-card text-muted-foreground [@media(hover:hover)]:hover:text-foreground",
								)}
							>
								Dropped before the end
							</button>
						</div>
					) : null}
					<LogRatingHeroSlider
						sweepAtEnds
						value={rating ?? RESTING_SCORE}
						isUnrated={rating == null}
						onChange={setRating}
						averageRating={args.averageRating ?? null}
					/>
					<QuickLogRatingMetaRow
						className="mt-5"
						dateLabel="Listened"
						dateInputId="music-log-date"
						watchedDate={date}
						onWatchedDateChange={setDate}
						showFavorite
						liked={isLiked}
						onToggleLiked={() => setIsLiked((liked) => !liked)}
						popoverPositionerClassName={APP_MODAL_POPOVER_POSITIONER_CLASS}
					/>
					<div className="flex h-8 justify-center pt-2">
						{rating == null ? null : (
							<button
								type="button"
								onClick={() => setRating(null)}
								className="cursor-pointer rounded-full px-3 text-muted-foreground text-xs outline-none focus-visible:ring-2 focus-visible:ring-foreground [@media(hover:hover)]:hover:text-foreground"
							>
								Clear score
							</button>
						)}
					</div>
				</div>

				<fieldset className="mb-5 flex flex-col items-center gap-2 border-0 p-0">
					<legend className="mx-auto mb-2 text-muted-foreground text-xs">
						How you listened
					</legend>
					<div className="flex flex-wrap justify-center gap-1.5">
						{FORMAT_ENTRIES.map(([id, label]) => (
							<button
								key={id}
								type="button"
								aria-pressed={format === id}
								onClick={() => setFormat(format === id ? null : id)}
								className={cn(
									"h-9 cursor-pointer rounded-full px-4 font-medium text-sm outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-foreground",
									format === id
										? "bg-foreground text-background"
										: "bg-background text-muted-foreground [@media(hover:hover)]:hover:text-foreground",
								)}
							>
								{label}
							</button>
						))}
					</div>
				</fieldset>

				<div className="mb-5">
					<Label
						htmlFor="music-log-note"
						className="mb-2 block text-center text-muted-foreground text-xs"
					>
						Note
					</Label>
					<Textarea
						id="music-log-note"
						value={note}
						maxLength={NOTE_MAX}
						onChange={(event) => setNote(event.target.value)}
						placeholder="What stayed with you?"
						className="rounded-2xl border-transparent bg-background"
					/>
				</div>

				<fieldset className="mb-5 flex flex-col items-center space-y-2 border-0 p-0">
					<legend className="mx-auto text-muted-foreground text-xs">
						Who can see this
					</legend>
					<VisibilitySelect
						id="music-log-visibility"
						variant="pills"
						value={visibility ?? "public"}
						onChange={setVisibility}
					/>
				</fieldset>
			</div>

			<footer className="absolute inset-x-4 bottom-4 z-20 flex items-center justify-between gap-3">
				{log ? (
					<Button
						type="button"
						variant="ghost"
						size="pill"
						className="h-auto min-h-10 border-transparent py-2.5 text-destructive"
						disabled={busy !== null}
						onClick={() => void remove()}
					>
						Remove from diary
					</Button>
				) : (
					<span aria-hidden />
				)}
				<DetailMotionButtonWrap>
					<Button
						type="button"
						size="pill"
						className="hover:!bg-foreground hover:!text-background h-auto min-h-10 min-w-[8.5rem] bg-foreground px-5 py-2.5 text-background text-base"
						disabled={busy !== null || !isValidYmd(date)}
						onClick={() => void submit()}
					>
						{busy === "save" ? (
							<Loader4Glyph18 className="size-4 animate-spin" aria-hidden />
						) : null}
						{log
							? "Save changes"
							: isOwned(args.synced)
								? "Save"
								: "Add to diary"}
					</Button>
				</DetailMotionButtonWrap>
			</footer>
		</div>
	);
}

/** Mounted once in `AppShell`: a centred dialog on desktop, a sheet on phones. */
export function MusicQuickLogRoot() {
	const { args, close } = useMusicQuickLog();
	const isOpen = args !== null;
	const isMobileVaul = useSyncExternalStore(
		subscribeAppMobileVaul,
		getAppMobileVaulSnapshot,
		getAppMobileVaulServerSnapshot,
	);

	useEffect(() => {
		if (!isOpen || isMobileVaul) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") close();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [isOpen, isMobileVaul, close]);

	if (isMobileVaul) {
		return (
			<DetailVaulSheet
				open={isOpen}
				onOpenChange={(next) => {
					if (!next) close();
				}}
				appStack
				title={args?.title ?? "Quick Log"}
				description="Log this to your diary"
			>
				{args ? <MusicQuickLogBody args={args} onClose={close} /> : null}
			</DetailVaulSheet>
		);
	}

	return (
		<AnimatePresence>
			{args ? (
				<motion.div
					key="music-quick-log-overlay"
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					exit={{ opacity: 0 }}
					transition={{ duration: 0.18 }}
					className="modal-overlay-scrim fixed inset-0 z-[60] grid place-items-center bg-absolute-black/82"
					onClick={close}
				>
					<motion.div
						role="dialog"
						aria-modal="true"
						aria-labelledby="music-quick-log-title"
						initial={{ y: 32, opacity: 0, scale: 0.98 }}
						animate={{ y: 0, opacity: 1, scale: 1 }}
						exit={{ y: 16, opacity: 0, scale: 0.98 }}
						transition={{ duration: 0.18, ease: [0.165, 0.84, 0.44, 1] }}
						className="w-full max-w-xl"
						onClick={(event) => event.stopPropagation()}
					>
						<MusicQuickLogBody args={args} onClose={close} />
					</motion.div>
				</motion.div>
			) : null}
		</AnimatePresence>
	);
}
