"use client";

import { Button } from "@still/ui/components/button";
import { Input } from "@still/ui/components/input";
import { Label } from "@still/ui/components/label";
import { stillToast } from "@still/ui/components/still-toast";
import { cn } from "@still/ui/lib/utils";
import { Loader2, X } from "lucide-react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { create } from "zustand";

import { LogRatingSlider } from "@/components/log/log-rating-slider";
import { LogWatchedDatePicker } from "@/components/log/log-watched-date-picker";
import { DetailVaulSheet } from "@/components/movie/detail-vaul-sheet";
import {
	type ContentVisibility,
	VisibilitySelect,
} from "@/components/review/visibility-select";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import { MODAL_SHEET_SCROLL_CLASS } from "@/lib/app-modal-layer";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { labelForGamePlatformGroup } from "@/lib/game-platform-labels";
import {
	clampLogRatingDisplay,
	logRatingToDisplay,
	logRatingToStored,
} from "@/lib/log-rating";
import { formatTodayYmd, isValidYmd } from "@/lib/log-watched-date";
import { shouldRefreshRouteAfterMutation } from "@/lib/router-refresh-after-mutation";
import { stillApiOrigin } from "@/lib/still-api-origin";

const DEFAULT_RATING = 7;

type GameLogStatus = "playing" | "finished" | "dropped";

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

const STATUS_OPTIONS: { id: GameLogStatus; label: string }[] = [
	{ id: "playing", label: "Playing" },
	{ id: "finished", label: "Finished" },
	{ id: "dropped", label: "Dropped" },
];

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
		existing?.rating != null
			? clampLogRatingDisplay(logRatingToDisplay(existing.rating))
			: DEFAULT_RATING,
	);
	const [includeRating, setIncludeRating] = useState(() =>
		existing?.rating != null ? true : false,
	);
	const [gameStatus, setGameStatus] = useState<GameLogStatus>(
		existing?.gameStatus ?? "playing",
	);
	const [gamePlatform, setGamePlatform] = useState(
		existing?.gamePlatform ?? args.platforms[0] ?? "pc",
	);
	const [hours, setHours] = useState(() =>
		existing?.gameHours != null ? String(existing.gameHours) : "",
	);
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
		if (hours.trim() !== "") {
			const parsed = Number.parseFloat(hours);
			if (!Number.isFinite(parsed) || parsed < 0) return false;
		}
		return isValidYmd(watchedDate);
	}, [gamePlatform, hours, platformOptions.length, watchedDate]);

	const submit = useCallback(async () => {
		if (!canSubmit) return;
		setSaving(true);
		try {
			const hoursValue =
				hours.trim() === "" ? undefined : Number.parseFloat(hours);
			const payload = {
				gameId: args.gameId,
				gameStatus,
				...(gamePlatform ? { gamePlatform } : {}),
				...(hoursValue !== undefined ? { gameHours: hoursValue } : {}),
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
				toast.error("Could not save this game log");
				return;
			}
			if (data?.note) toast.message(data.note);
			else {
				stillToast.updated(
					isEdit ? `Updated “${args.title}”` : `Logged “${args.title}”`,
				);
			}
			args.onSuccess?.();
			if (shouldRefreshRouteAfterMutation(pathname)) {
				router.refresh();
			}
			onClose();
		} catch {
			toast.error("Could not save this game log");
		} finally {
			setSaving(false);
		}
	}, [
		args,
		canSubmit,
		gamePlatform,
		gameStatus,
		hours,
		includeRating,
		isEdit,
		onClose,
		pathname,
		ratingDisplay,
		router,
		visibility,
		visibilityTouched,
		watchedDate,
	]);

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
				<div className="flex flex-col items-center gap-4 pb-6">
					{args.coverUrl ? (
						<div className="relative aspect-2/3 w-[6.5rem] overflow-hidden rounded-2xl bg-background">
							<Image
								src={args.coverUrl}
								alt=""
								fill
								className="object-cover"
								sizes="6.5rem"
								unoptimized
							/>
						</div>
					) : null}
					<h2 className="text-center font-semibold text-foreground text-xl">
						{isEdit ? "Update your log" : "Quick Log"}
					</h2>
					<p className="text-center text-muted-foreground text-sm">
						{args.title}
					</p>
				</div>

				<fieldset className="mb-5 space-y-2 border-0 p-0">
					<legend className="mb-2 text-muted-foreground text-xs">Status</legend>
					<SegmentedPillToolbar
						layoutId="game-quick-log-status"
						aria-label="Game status"
						value={gameStatus}
						onChange={(next) => setGameStatus(next as GameLogStatus)}
						options={STATUS_OPTIONS}
					/>
				</fieldset>

				{platformOptions.length > 0 ? (
					<fieldset className="mb-5 space-y-2 border-0 p-0">
						<legend className="mb-2 text-muted-foreground text-xs">
							Platform
						</legend>
						<SegmentedPillToolbar
							layoutId="game-quick-log-platform"
							aria-label="Platform played on"
							value={gamePlatform}
							onChange={setGamePlatform}
							options={platformOptions}
						/>
					</fieldset>
				) : null}

				<div className="mb-5 space-y-2">
					<Label htmlFor="game-hours" className="text-muted-foreground text-xs">
						Hours played (optional)
					</Label>
					<Input
						id="game-hours"
						type="number"
						min={0}
						step={0.1}
						inputMode="decimal"
						className="rounded-2xl border-transparent bg-background text-base"
						value={hours}
						onChange={(e) => setHours(e.target.value)}
						autoComplete="off"
						spellCheck={false}
					/>
				</div>

				<div className="mb-5">
					<LogWatchedDatePicker
						value={watchedDate}
						onChange={setWatchedDate}
						label="Played on"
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

				<fieldset className="mb-6 space-y-3 border-0 p-0">
					<legend className="text-muted-foreground text-xs">Score</legend>
					<SegmentedPillToolbar
						layoutId="game-quick-log-rating-toggle"
						aria-label="Include score"
						value={includeRating ? "yes" : "no"}
						onChange={(next) => setIncludeRating(next === "yes")}
						options={[
							{ id: "no", label: "No score" },
							{ id: "yes", label: "Rated" },
						]}
					/>
					{includeRating ? (
						<LogRatingSlider
							value={clampLogRatingDisplay(ratingDisplay)}
							onChange={setRatingDisplay}
							averageRating={args.averageRating ?? null}
						/>
					) : null}
				</fieldset>
			</div>

			<footer className="absolute inset-x-4 bottom-4 z-20 flex justify-center">
				<Button
					type="button"
					size="pill"
					className="min-w-[10rem]"
					disabled={!canSubmit || saving}
					onClick={() => void submit()}
				>
					{saving ? <Loader2 className="size-4 animate-spin" /> : null}
					{isEdit ? "Save log" : "Log game"}
				</Button>
			</footer>
		</div>
	);
}

/** Game Quick Log — mounted once in `AppShell`. */
export function GameQuickLogRoot() {
	const { isOpen, args, close } = useGameQuickLog();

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
