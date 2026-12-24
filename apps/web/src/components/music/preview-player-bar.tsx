"use client";

import IconAppleMusic from "@still/ui/icons/apple-music";
import IconHeartFilled from "@still/ui/icons/heart-filled";
import { ChevronDownGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronDownGlyph18";
import { ChevronLeftGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronLeftGlyph18";
import { ChevronRightGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronRightGlyph18";
import { cn } from "@still/ui/lib/utils";
import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { RecordDisc } from "@/components/music/album-sleeve";
import { LogPlayingButton } from "@/components/music/log-playing";
import { ProviderMark } from "@/components/music/music-marks";
import { PlayerDock } from "@/components/music/player-dock";
import { PlayerQueue } from "@/components/music/player-queue";
import { PreviewIcon } from "@/components/music/preview-button";
import { HoverHint } from "@/components/ui/hover-hint";
import { setCiderFavorite } from "@/lib/music/cider";
import { refreshCider } from "@/lib/music/cider-player";
import { formatTrackLength } from "@/lib/music/music-format";
import type { PreviewTrack } from "@/lib/music/player-store";
import {
	playerClock,
	seekPlayer,
	stepPreview,
	togglePreview,
	usePreviewPlayer,
} from "@/lib/music/preview-player";
import { toast } from "@/lib/toast";

/** Calls `paint` on every frame while the music plays, and once when it stops. */
function usePlayerFrames(paint: () => void, isPlaying: boolean): void {
	const latest = useRef(paint);
	useEffect(() => {
		latest.current = paint;
	});
	useEffect(() => {
		let frame = 0;
		const tick = () => {
			latest.current();
			if (isPlaying) frame = requestAnimationFrame(tick);
		};
		tick();
		return () => cancelAnimationFrame(frame);
	}, [isPlaying]);
}

const clockText = (seconds: number) =>
	formatTrackLength(Math.floor(seconds) * 1000) ?? "0:00";

const SEEK_STEP = 5;

/** Where the song is. Drag it, or use the arrow keys, to go somewhere else. */
function SeekBar({ isPlaying }: { isPlaying: boolean }) {
	const inputRef = useRef<HTMLInputElement>(null);
	const fillRef = useRef<HTMLSpanElement>(null);
	const elapsedRef = useRef<HTMLSpanElement>(null);
	const lengthRef = useRef<HTMLSpanElement>(null);
	const isDragging = useRef(false);

	function paint(elapsed: number, duration: number) {
		const input = inputRef.current;
		if (!input || !fillRef.current) return;
		const part = duration > 0 ? Math.min(1, elapsed / duration) : 0;
		fillRef.current.style.transform = `scaleX(${part})`;
		const now = clockText(elapsed);
		// Text and the slider only change once a second.
		if (elapsedRef.current && elapsedRef.current.textContent !== now) {
			elapsedRef.current.textContent = now;
			input.setAttribute("aria-valuetext", `${now} of ${clockText(duration)}`);
		}
		const length = duration > 0 ? clockText(duration) : "–:––";
		if (lengthRef.current && lengthRef.current.textContent !== length) {
			lengthRef.current.textContent = length;
		}
		if (!isDragging.current) {
			input.max = String(duration || 1);
			input.value = String(elapsed);
		}
	}

	usePlayerFrames(() => {
		if (isDragging.current) return;
		const { elapsed, duration } = playerClock();
		paint(elapsed, duration);
	}, isPlaying);

	function commit() {
		if (!isDragging.current || !inputRef.current) return;
		isDragging.current = false;
		seekPlayer(Number(inputRef.current.value));
	}

	return (
		<div className="flex items-center gap-2.5 text-muted-foreground text-xs tabular-nums">
			<span ref={elapsedRef} aria-hidden className="w-8 shrink-0">
				0:00
			</span>
			<span className="relative flex h-5 flex-1 items-center">
				<span
					aria-hidden
					className="h-1 w-full overflow-hidden rounded-full bg-foreground/15"
				>
					<span
						ref={fillRef}
						className="block size-full origin-left bg-foreground"
						style={{ transform: "scaleX(0)" }}
					/>
				</span>
				<input
					ref={inputRef}
					type="range"
					aria-label="Place in the song"
					min={0}
					max={1}
					step={0.1}
					defaultValue={0}
					onPointerDown={() => {
						isDragging.current = true;
					}}
					onPointerUp={commit}
					onPointerCancel={commit}
					onChange={(event) => {
						if (!isDragging.current) return;
						const { duration } = playerClock();
						paint(Number(event.target.value), duration);
					}}
					onKeyDown={(event) => {
						const by = { ArrowLeft: -SEEK_STEP, ArrowRight: SEEK_STEP }[
							event.key
						];
						if (!by) return;
						event.preventDefault();
						const { elapsed, duration } = playerClock();
						seekPlayer(Math.min(Math.max(elapsed + by, 0), duration));
					}}
					className="music-seek absolute inset-0 size-full cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-foreground"
				/>
			</span>
			<span ref={lengthRef} aria-hidden className="w-8 shrink-0 text-right">
				–:––
			</span>
		</div>
	);
}

const CONTROL_CLASS =
	"flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none transition-[background-color,scale] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-foreground active:scale-[0.96] disabled:cursor-default disabled:opacity-35 [@media(hover:hover)]:enabled:hover:bg-foreground/10";

/** The heart of the song Cider plays, set there and in the diary. */
function BarHeart({
	track,
	isFavorite,
}: {
	track: PreviewTrack;
	isFavorite: boolean;
}) {
	const [pending, setPending] = useState<boolean | null>(null);
	const isOn = pending ?? isFavorite;

	async function set(next: boolean) {
		setPending(next);
		try {
			const { title, artistName, coverUrl, appleUrl } = track;
			await setCiderFavorite(
				{ title, artistName, albumTitle: null, coverUrl, url: appleUrl },
				next,
			);
			await refreshCider();
		} catch {
			toast.failed("Couldn't change this favorite", () => void set(next));
		} finally {
			setPending(null);
		}
	}

	return (
		<button
			type="button"
			aria-label="Favorite"
			aria-pressed={isOn}
			disabled={pending !== null}
			onClick={() => void set(!isOn)}
			className={cn(CONTROL_CLASS, "disabled:opacity-100 max-sm:hidden")}
		>
			<IconHeartFilled
				size="16px"
				aria-hidden
				className={isOn ? "text-red-500" : "text-muted-foreground"}
			/>
		</button>
	);
}

/** Apple asks for this line wherever a clip plays. */
const CLIP_CREDIT = "Preview provided courtesy of iTunes";

function TrackText({
	track,
	isCider,
}: {
	track: PreviewTrack;
	isCider: boolean;
}) {
	return (
		<div className="min-w-0 flex-1">
			<p className="truncate font-semibold text-base text-foreground">
				{track.albumId ? (
					<Link
						href={`/music/albums/${track.albumId}`}
						className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-foreground"
					>
						{track.title}
					</Link>
				) : (
					track.title
				)}
			</p>
			<p className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-sm">
				<span className="truncate">{track.artistName}</span>
				{isCider ? (
					<span className="inline-flex shrink-0 items-center gap-1.5 text-xs">
						<ProviderMark provider="cider" />
						in Cider
					</span>
				) : null}
			</p>
		</div>
	);
}

function ClipCredit({ track }: { track: PreviewTrack }) {
	return (
		<p className="flex items-center justify-between gap-3 text-muted-foreground text-xs">
			<span className="truncate">{CLIP_CREDIT}</span>
			{track.appleUrl ? (
				<a
					href={track.appleUrl}
					target="_blank"
					rel="noreferrer"
					className="inline-flex shrink-0 items-center gap-1.5 rounded-full font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-foreground"
				>
					<IconAppleMusic size={14} />
					Apple Music
				</a>
			) : null}
		</p>
	);
}

function Controls({ track, hide }: { track: PreviewTrack; hide: () => void }) {
	const { source, queue, index, status, isFavorite } = usePreviewPlayer();
	const isPlaying = status === "playing";
	const isCider = source === "cider";
	// Cider has more to play than this queue: its autoplay goes on.
	const canStep = isCider || queue.length > 1;
	return (
		<div className="flex shrink-0 items-center gap-1">
			{isCider ? (
				<>
					<LogPlayingButton
						key={`log|${track.title}|${track.artistName}`}
						song={{ ...track, isFavorite: isFavorite ?? false }}
						className="mr-1 h-9 bg-card px-3.5 text-foreground text-sm max-sm:hidden [@media(hover:hover)]:hover:bg-foreground/20"
					/>
					<BarHeart
						key={`heart|${track.title}|${track.artistName}`}
						track={track}
						isFavorite={isFavorite ?? false}
					/>
				</>
			) : null}
			{canStep ? (
				<button
					type="button"
					aria-label="Previous song"
					disabled={!isCider && index === 0}
					onClick={() => stepPreview(-1)}
					className={cn(CONTROL_CLASS, "max-sm:hidden")}
				>
					<ChevronLeftGlyph18 aria-hidden className="size-4" />
				</button>
			) : null}
			<button
				type="button"
				aria-label={isPlaying ? "Pause" : "Play"}
				disabled={status === "loading"}
				onClick={togglePreview}
				className={cn(
					CONTROL_CLASS,
					"size-11 bg-foreground text-background disabled:opacity-100 [@media(hover:hover)]:enabled:hover:bg-foreground/85",
				)}
			>
				<PreviewIcon view={status} />
			</button>
			{canStep ? (
				<button
					type="button"
					aria-label="Next song"
					disabled={!isCider && index === queue.length - 1}
					onClick={() => stepPreview(1)}
					className={CONTROL_CLASS}
				>
					<ChevronRightGlyph18 aria-hidden className="size-4" />
				</button>
			) : null}
			<HoverHint label="Hide player">
				<button
					type="button"
					aria-label="Hide player"
					onClick={hide}
					className={CONTROL_CLASS}
				>
					<ChevronDownGlyph18 aria-hidden className="size-4" />
				</button>
			</HoverHint>
		</div>
	);
}

/** The song that is playing, on every page. Mounted once in each shell. */
export function PreviewPlayerBar() {
	const { source, queue, index, status } = usePreviewPlayer();
	const track = status === "idle" ? undefined : queue[index];
	const isPlaying = status === "playing";
	const isCider = source === "cider";

	return (
		<AnimatePresence>
			{track ? (
				<PlayerDock
					key="player"
					coverUrl={track.coverUrl}
					closedNote={isCider ? null : CLIP_CREDIT}
					queue={<PlayerQueue />}
				>
					{(hide) => (
						<div className="flex items-center gap-4">
							<RecordDisc
								coverUrl={track.coverUrl}
								isSpinning={isPlaying}
								className="size-16 shrink-0 sm:size-20"
							/>
							<div className="flex min-w-0 flex-1 flex-col gap-1">
								<div className="flex items-center gap-3">
									<TrackText track={track} isCider={isCider} />
									<Controls track={track} hide={hide} />
								</div>
								<SeekBar isPlaying={isPlaying} />
								{isCider ? null : <ClipCredit track={track} />}
							</div>
						</div>
					)}
				</PlayerDock>
			) : null}
		</AnimatePresence>
	);
}
