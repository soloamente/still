"use client";

import { XmarkGlyph18 } from "@still/ui/icons/nucleo-ui/XmarkGlyph18";
import { cn } from "@still/ui/lib/utils";
import {
	AnimatePresence,
	motion,
	useMotionValue,
	useReducedMotion,
	useTransform,
} from "motion/react";
import { useRef } from "react";

import { CoverImage, PlayingBars } from "@/components/music/album-sleeve";
import { formatTrackLength } from "@/lib/music/music-format";
import type { PreviewTrack } from "@/lib/music/player-store";
import {
	playFromQueue,
	removeFromQueue,
	stopPreview,
	togglePreview,
	usePreviewPlayer,
} from "@/lib/music/preview-player";
import { canRemoveAt } from "@/lib/music/queue-edit";

/** How far a row is pulled before letting go removes it. */
const REMOVE_PX = 104;

const COLUMNS =
	"grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:grid-cols-[minmax(0,5fr)_minmax(0,3fr)_7rem]";

function QueueRow({
	track,
	place,
	canRemove,
	isPlaying,
	onPlay,
	onRemove,
}: {
	track: PreviewTrack;
	/** 0 plays now, 1 is next. */
	place: number;
	canRemove: boolean;
	isPlaying: boolean;
	onPlay: () => void;
	onRemove: () => void;
}) {
	const x = useMotionValue(0);
	const hint = useTransform(x, [12, REMOVE_PX], [0, 1]);
	const hasDragged = useRef(false);
	const reduceMotion = useReducedMotion();
	const isCurrent = place === 0;
	const action = isCurrent && isPlaying ? "Pause" : "Play";

	return (
		<motion.li
			layout={reduceMotion ? false : "position"}
			exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 120 }}
			transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
			className="group/row relative overflow-hidden rounded-2xl"
		>
			<motion.span
				aria-hidden
				style={{ opacity: hint }}
				className="absolute inset-y-0 left-0 flex w-[104px] items-center justify-center font-medium text-foreground text-sm"
			>
				Remove
			</motion.span>
			<motion.div
				drag={canRemove ? "x" : false}
				dragDirectionLock
				dragSnapToOrigin
				dragConstraints={{ left: 0 }}
				dragElastic={0}
				dragMomentum={false}
				onPointerDown={() => {
					hasDragged.current = false;
				}}
				onDragStart={() => {
					hasDragged.current = true;
				}}
				onDragEnd={(_, { offset }) => {
					// `x` is on its way back by now.
					if (offset.x >= REMOVE_PX) onRemove();
				}}
				style={{ x }}
				className={cn(
					COLUMNS,
					"relative touch-pan-y select-none rounded-2xl px-2.5 py-2 transition-colors duration-150",
					isCurrent
						? "bg-card"
						: "[@media(hover:hover)]:group-hover/row:bg-foreground/5",
				)}
			>
				<button
					type="button"
					aria-label={`${action} ${track.title}`}
					aria-current={isCurrent || undefined}
					onClick={({ detail }) => {
						// A key press has no detail, and never ends a drag.
						if (detail === 0 || !hasDragged.current) onPlay();
					}}
					className="absolute inset-0 cursor-pointer rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-inset"
				/>
				<span className="pointer-events-none flex min-w-0 items-center gap-3">
					<span className="size-10 shrink-0 overflow-hidden rounded-lg">
						<CoverImage coverUrl={track.coverUrl} size={250} />
					</span>
					<span className="min-w-0">
						<span className="block truncate font-medium text-foreground">
							{track.title}
						</span>
						<span className="block truncate text-muted-foreground text-sm sm:hidden">
							{track.artistName}
						</span>
					</span>
				</span>
				<span className="pointer-events-none truncate text-muted-foreground text-sm max-sm:hidden">
					{track.artistName}
				</span>
				<span className="pointer-events-none flex h-9 items-center justify-end gap-2.5 text-muted-foreground text-sm tabular-nums">
					{isCurrent ? (
						<PlayingBars isPlaying={isPlaying} className="text-foreground" />
					) : null}
					{place === 1 ? (
						<span className="rounded-full bg-foreground px-2 py-0.5 font-medium text-background text-xs">
							Next
						</span>
					) : null}
					<span
						className={cn(
							canRemove &&
								"group-focus-within/row:hidden [@media(hover:hover)]:group-hover/row:hidden",
						)}
					>
						{formatTrackLength(track.lengthMs)}
					</span>
					{canRemove ? (
						<button
							type="button"
							aria-label={`Remove ${track.title} from the queue`}
							onClick={onRemove}
							className="sr-only pointer-events-auto size-9 cursor-pointer items-center justify-center rounded-full text-foreground outline-none focus-visible:ring-2 focus-visible:ring-foreground group-focus-within/row:not-sr-only group-focus-within/row:flex [@media(hover:hover)]:hover:bg-foreground/10 [@media(hover:hover)]:group-hover/row:not-sr-only [@media(hover:hover)]:group-hover/row:flex"
						>
							<XmarkGlyph18 aria-hidden className="size-4" />
						</button>
					) : null}
				</span>
			</motion.div>
		</motion.li>
	);
}

/** The song that plays and what comes after it. Pull a row right to remove it. */
export function PlayerQueue() {
	const { source, queue, index, status } = usePreviewPlayer();
	const upNext = queue.slice(index);
	const isPlaying = status === "playing";

	return (
		<>
			<div className="flex h-10 shrink-0 items-center justify-between pr-1 pl-2.5">
				<h2 className="font-semibold text-foreground">Up next</h2>
				<button
					type="button"
					onClick={stopPreview}
					className="h-9 cursor-pointer rounded-full bg-card px-3.5 font-medium text-foreground text-sm outline-none transition-[background-color,scale] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-foreground active:scale-[0.96] [@media(hover:hover)]:hover:bg-foreground/20"
				>
					{source === "cider" ? "Stop following Cider" : "Stop preview"}
				</button>
			</div>
			<ul
				data-lenis-prevent
				className="player-dock-list scrollbar-none mt-2 min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain pb-10"
			>
				<AnimatePresence initial={false}>
					{upNext.map((track, place) => (
						<QueueRow
							key={`${track.songId}|${track.title}`}
							track={track}
							place={place}
							isPlaying={isPlaying}
							canRemove={canRemoveAt(queue.length, index, index + place)}
							onPlay={() =>
								place === 0 ? togglePreview() : playFromQueue(index + place)
							}
							onRemove={() => void removeFromQueue(index + place)}
						/>
					))}
				</AnimatePresence>
				{upNext.length === 1 ? (
					<li className="px-2.5 py-3 text-muted-foreground text-sm">
						{source === "cider"
							? "Cider picks what comes after this."
							: "Nothing after this song."}
					</li>
				) : null}
			</ul>
		</>
	);
}
