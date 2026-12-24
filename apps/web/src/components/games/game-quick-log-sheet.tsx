"use client";

import { Button } from "@still/ui/components/button";
import { Label } from "@still/ui/components/label";
import { cn } from "@still/ui/lib/utils";
import { Loader2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { create } from "zustand";
import { GameHoursField } from "@/components/games/game-hours-field";
import {
	type GameLogStatus,
	GameStatusDatePills,
} from "@/components/games/game-status-date-pills";
import { LogRatingHeroSlider } from "@/components/log/log-rating-hero-slider";
import { QuickLogPosterStack } from "@/components/log/quick-log-poster-stack";
import { DetailMotionButtonWrap } from "@/components/movie/detail-motion-pressable";
import { DetailVaulSheet } from "@/components/movie/detail-vaul-sheet";
import {
	type ContentVisibility,
	VisibilitySelect,
} from "@/components/review/visibility-select";
import { StillPopoverSelect } from "@/components/ui/still-popover-select";
import {
	getAppMobileVaulServerSnapshot,
	getAppMobileVaulSnapshot,
	subscribeAppMobileVaul,
} from "@/lib/app-mobile-vaul";
import { MODAL_SHEET_SCROLL_CLASS } from "@/lib/app-modal-layer";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { gameHoursFromLog, gameHoursPayload } from "@/lib/game-hours-input";
import { labelForGamePlatformGroup } from "@/lib/game-platform-labels";
import { igdbPosterDisplayUrl } from "@/lib/igdb-image-url";
import {
	clampLogRatingDisplay,
	logRatingToDisplay,
	logRatingToStored,
} from "@/lib/log-rating";
import { LOG_RATING_MORPH_TRANSITION } from "@/lib/log-rating-motion";
import { formatTodayYmd, isValidYmd } from "@/lib/log-watched-date";
import { shouldRefreshRouteAfterMutation } from "@/lib/router-refresh-after-mutation";
import { stillApiOrigin } from "@/lib/still-api-origin";
import { toast } from "@/lib/toast";
import { useLatestFormRun } from "@/lib/use-latest-form-run";

const DEFAULT_RATING = 7;

export type GameViewerLog = {
	id: string;
	rating: number | null;
	gameStatus: GameLogStatus | null;
	gameHours: string | null;
	gamePlatform: string | null;
	watchedAt: string;
	visibility: ContentVisibility;
};

export type GameQuickLogArgs = {
	gameId: number;
	title: string;
	coverUrl?: string | null;
	platforms: string[];
	averageRating?: number | null;
	/** Prefill when the patron already has a log row. */
	existingLog?: GameViewerLog | null;
	onSuccess?: () => void;
};

type Store = {
	isOpen: boolean;
	args: GameQuickLogArgs | null;
	open: (args: GameQuickLogArgs) => void;
	close: () => void;
};

export const useGameQuickLog = create<Store>((set) => ({
	isOpen: false,
	args: null,
	open: (args) => set({ isOpen: true, args }),
	close: () => set({ isOpen: false, args: null }),
}));

function ymdToNoonIso(ymd: string): string {
	return new Date(`${ymd}T12:00:00`).toISOString();
}

function isoToLocalYmd(iso: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return formatTodayYmd();
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, "0");
	const day = String(d.getDate()).padStart(2, "0");
	return `${y}-${m}-${day}`;
}

function GameQuickLogBody({
	args,
	onClose,
}: {
	args: GameQuickLogArgs;
	onClose: () => void;
}) {
	const router = useRouter();
	const pathname = usePathname();
	const existing = args.existingLog ?? null;
	const isEdit = existing != null;

	const platformOptions = useMemo(
		() =>
			args.platforms.map((id) => ({
				id,
				label: labelForGamePlatformGroup(id),
			})),
		[args.platforms],
	);

	const [ratingDisplay, setRatingDisplay] = useState(() =>
		clampLogRatingDisplay(
			logRatingToDisplay(existing?.rating ?? null) ?? DEFAULT_RATING,
		),
	);
	const [gameStatus, setGameStatus] = useState<GameLogStatus>(
		existing?.gameStatus ?? "playing",
	);
	const [gamePlatform, setGamePlatform] = useState(
		existing?.gamePlatform ?? args.platforms[0] ?? "pc",
	);
	const [initialHours] = useState(() => gameHoursFromLog(existing?.gameHours));
	/** Only read on save, so holding or dragging hours never redraws the sheet. */
	const hoursRef = useRef(initialHours);
	const handleHoursChange = useCallback((hours: number | null) => {
		hoursRef.current = hours;
	}, []);
	const [watchedDate, setWatchedDate] = useState(() =>
		existing?.watchedAt ? isoToLocalYmd(existing.watchedAt) : formatTodayYmd(),
	);
	const [visibility, setVisibility] = useState<ContentVisibility>(
		existing?.visibility ?? "public",
	);
	const [visibilityTouched, setVisibilityTouched] = useState(isEdit);
	const [saving, setSaving] = useState(false);

	const canSubmit = useMemo(() => {
		if (platformOptions.length > 0 && !gamePlatform) return false;
		return isValidYmd(watchedDate);
	}, [gamePlatform, platformOptions.length, watchedDate]);

	/** A score only makes sense once the game is over (Finished or Dropped). */
	const canRate = gameStatus !== "playing";

	const latestSubmit = useLatestFormRun(args, submit);

	/** **Save rating** stores the score; **Skip** logs the game without one. */
	async function submit({ includeRating }: { includeRating: boolean }) {
		if (!canSubmit) return;
		setSaving(true);
		try {
			const payload = {
				gameId: args.gameId,
				gameStatus,
				...(gamePlatform ? { gamePlatform } : {}),
				...gameHoursPayload(hoursRef.current, existing?.gameHours),
				watchedAt: ymdToNoonIso(watchedDate),
				...(includeRating
					? { rating: logRatingToStored(ratingDisplay) ?? undefined }
					: {}),
				...(visibilityTouched ? { visibility } : {}),
			};

			const response = await fetch(`${stillApiOrigin()}/api/logs`, {
				method: "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(payload),
			});
			const data = (await response.json().catch(() => null)) as {
				note?: string | null;
			} | null;
			if (!response.ok) {
				toast.failed("Couldn't save this game log", () =>
					(latestSubmit(args) ?? submit)({ includeRating }),
				);
				return;
			}
			if (data?.note) toast.message(data.note);
			else {
				toast.success(isEdit ? "Diary updated" : "Added to your diary", {
					art: { title: args.title, posterUrl: args.coverUrl },
					score: includeRating ? ratingDisplay : null,
				});
			}
			args.onSuccess?.();
			if (shouldRefreshRouteAfterMutation(pathname)) {
				router.refresh();
			}
			// A retry can land after this sheet has closed.
			if (latestSubmit(args)) onClose();
		} catch {
			toast.failed("Couldn't save this game log", () =>
				(latestSubmit(args) ?? submit)({ includeRating }),
			);
		} finally {
			setSaving(false);
		}
	}

	return (
		<div className="relative flex max-h-[min(92svh,720px)] flex-col overflow-hidden rounded-t-[2rem] bg-card px-6 pt-6 pb-28 shadow-2xl md:rounded-[2rem] md:px-8 md:pt-8">
			<button
				type="button"
				className={cn(
					"absolute top-4 right-4 z-20 flex size-10 items-center justify-center rounded-full bg-background text-muted-foreground",
					DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
				)}
				aria-label="Close"
				onClick={onClose}
			>
				<X className="size-5" />
			</button>
			<div className={MODAL_SHEET_SCROLL_CLASS}>
				<div className="flex flex-col items-center pb-6">
					{args.coverUrl ? (
						<QuickLogPosterStack
							posterUrl={igdbPosterDisplayUrl(args.coverUrl)}
						/>
					) : null}
					<h2
						id="game-quick-log-title"
						className="text-balance text-center font-semibold text-foreground text-xl"
					>
						{canRate ? "How would you rate it?" : "Where are you at?"}
					</h2>
					<p className="mt-1 text-center text-muted-foreground text-sm">
						{args.title}
					</p>
				</div>

				{/* Tracking first: status (+ its date) · platform. The score only
				    opens once the game is Finished or Dropped. */}
				<div className="mb-5 rounded-[1.75rem] bg-background p-3">
					<div className="flex flex-wrap items-center gap-2 px-1.5">
						<GameStatusDatePills
							status={gameStatus}
							onStatusChange={setGameStatus}
							date={watchedDate}
							onDateChange={setWatchedDate}
						/>
						{platformOptions.length > 0 ? (
							<div className="ml-auto">
								<StillPopoverSelect
									id="game-quick-log-platform"
									value={gamePlatform}
									onChange={setGamePlatform}
									options={platformOptions.map((o) => ({
										value: o.id,
										label: o.label,
									}))}
									placeholder="Platform"
									listAriaLabel="Platform played on"
									wrapperClassName="min-h-0 w-auto"
									triggerClassName="h-11 w-auto gap-1.5 rounded-full bg-card px-4 font-medium text-sm"
									contentClassName="w-auto min-w-44"
									popoverAlign="end"
									popoverSide="bottom"
									surface="card"
								/>
							</div>
						) : null}
					</div>
					<AnimatePresence initial={false}>
						{canRate ? (
							<motion.div
								key="game-rating"
								className="overflow-hidden"
								initial={{ height: 0, opacity: 0, filter: "blur(4px)" }}
								animate={{ height: "auto", opacity: 1, filter: "blur(0px)" }}
								exit={{ height: 0, opacity: 0, filter: "blur(4px)" }}
								transition={LOG_RATING_MORPH_TRANSITION}
							>
								<LogRatingHeroSlider
									sweepAtEnds
									className="pt-5"
									value={clampLogRatingDisplay(ratingDisplay)}
									onChange={setRatingDisplay}
									averageRating={args.averageRating ?? null}
								/>
							</motion.div>
						) : null}
					</AnimatePresence>
				</div>

				<div className="mb-5 flex flex-col items-center gap-2">
					<Label htmlFor="game-hours" className="text-muted-foreground text-xs">
						Hours played (optional)
					</Label>
					<GameHoursField
						id="game-hours"
						initialValue={initialHours}
						onChange={handleHoursChange}
						className="w-full"
					/>
				</div>

				<fieldset className="mb-5 flex flex-col items-center space-y-2 border-0 p-0">
					<legend className="text-muted-foreground text-xs">
						Who can see this
					</legend>
					<VisibilitySelect
						id="game-log-visibility"
						variant="pills"
						value={visibility}
						onChange={(next) => {
							setVisibility(next);
							setVisibilityTouched(true);
						}}
					/>
				</fieldset>
			</div>

			{/* Same footer as the film Quick Log: Skip = log without a score.
			    While Playing there is no score yet, so only progress is saved. */}
			<footer className="absolute inset-x-4 bottom-4 z-20 flex items-center justify-between gap-3">
				{canRate ? (
					<DetailMotionButtonWrap>
						<Button
							type="button"
							variant="ghost"
							size="pill"
							className={cn(
								"h-auto min-h-10 min-w-[5.5rem] border-transparent bg-background py-2.5 text-muted-foreground",
								DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
							)}
							disabled={!canSubmit || saving}
							onClick={() => void submit({ includeRating: false })}
						>
							Skip
						</Button>
					</DetailMotionButtonWrap>
				) : (
					<span aria-hidden />
				)}
				<DetailMotionButtonWrap>
					<Button
						type="button"
						variant="default"
						size="pill"
						className="hover:!bg-foreground hover:!text-background h-auto min-h-10 min-w-[8.5rem] bg-foreground px-5 py-2.5 text-background text-base"
						disabled={!canSubmit || saving}
						onClick={() => void submit({ includeRating: canRate })}
					>
						{saving ? (
							<Loader2 className="size-3.5 animate-spin" aria-hidden />
						) : null}
						{isEdit ? "Save" : canRate ? "Save rating" : "Save progress"}
					</Button>
				</DetailMotionButtonWrap>
			</footer>
		</div>
	);
}

/**
 * Game Quick Log — mounted once in `AppShell`. Same shell as the film Quick
 * Log: a centred dialog on desktop, a bottom sheet on phones.
 */
export function GameQuickLogRoot() {
	const { isOpen, args, close } = useGameQuickLog();
	const isMobileVaul = useSyncExternalStore(
		subscribeAppMobileVaul,
		getAppMobileVaulSnapshot,
		getAppMobileVaulServerSnapshot,
	);

	useEffect(() => {
		if (!isOpen || isMobileVaul) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") close();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [isOpen, isMobileVaul, close]);

	if (!isMobileVaul) {
		return (
			<AnimatePresence>
				{isOpen && args ? (
					<motion.div
						key="game-quick-log-overlay"
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						transition={{ duration: 0.18 }}
						className="modal-overlay-scrim fixed inset-0 z-50 grid place-items-center bg-absolute-black/82 backdrop-blur-sm"
						onClick={close}
					>
						<motion.div
							key="game-quick-log-panel"
							role="dialog"
							aria-modal="true"
							aria-labelledby="game-quick-log-title"
							initial={{ y: 32, opacity: 0, scale: 0.98 }}
							animate={{ y: 0, opacity: 1, scale: 1 }}
							exit={{ y: 16, opacity: 0, scale: 0.98 }}
							transition={{ duration: 0.18, ease: [0.165, 0.84, 0.44, 1] }}
							className="w-full max-w-xl"
							onClick={(e) => e.stopPropagation()}
						>
							<GameQuickLogBody args={args} onClose={close} />
						</motion.div>
					</motion.div>
				) : null}
			</AnimatePresence>
		);
	}

	return (
		<DetailVaulSheet
			open={isOpen}
			onOpenChange={(next) => {
				if (!next) close();
			}}
			appStack
			title={args?.title ?? "Quick Log"}
			description="Log this game to your diary"
		>
			{args ? <GameQuickLogBody args={args} onClose={close} /> : null}
		</DetailVaulSheet>
	);
}
