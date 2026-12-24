"use client";

import { XmarkGlyph18 } from "@still/ui/icons/nucleo-ui/XmarkGlyph18";
import { cn } from "@still/ui/lib/utils";
import {
	Dialog,
	DialogBackdrop,
	DialogContent,
	DialogTitle,
} from "@ui-sdk/react/dialog";
import { type RefObject, useMemo, useRef, useState } from "react";

import {
	CinemaCardStage,
	type CinemaCardStageHandle,
} from "@/components/gamification/cinema-card/cinema-card-stage";
import { CinemaCardStill } from "@/components/gamification/cinema-card/cinema-card-still";
import {
	CINEMA_CARD_MATERIALS,
	type CinemaCardData,
	type CinemaCardLevelId,
	currentCinemaCardLevel,
	formatFilms,
} from "@/lib/cinema-card/levels";
import { formatDate } from "@/lib/format";

/**
 * Full screen, so a tilted card is never cut off. The card needs a dark room
 * whatever the theme, so colours here are fixed.
 */
const CONTENT_CLASS = cn(
	"fixed inset-0 z-[251] mx-auto flex h-svh w-[min(100vw,46rem)] flex-col items-center gap-5 overflow-y-auto overflow-x-hidden px-4 py-6 text-white outline-none [justify-content:safe_center] [scrollbar-width:none]",
	"transition-[opacity,scale] duration-200 ease-out data-ending-style:scale-[0.97] data-starting-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
);
const BACKDROP_CLASS =
	"fixed inset-0 z-[250] bg-black/95 transition-opacity duration-200 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none";
const BUTTON_CLASS =
	"inline-flex cursor-pointer items-center justify-center rounded-full bg-white/12 font-medium text-sm text-white outline-none transition-[background-color,scale] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-white/70 active:scale-[0.97] motion-reduce:active:scale-100 [@media(hover:hover)]:hover:bg-white/20";

/** The card up close: drag it round, turn it over, look back at earlier levels. */
export function CinemaCardViewer({
	open,
	onOpenChange,
	card,
	handle,
	upgradedFrom = null,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	card: CinemaCardData;
	handle: string | null;
	/** Plays the upgrade from this level to the current one. */
	upgradedFrom?: CinemaCardLevelId | null;
}) {
	const turnRef = useRef<HTMLButtonElement>(null);

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogBackdrop className={BACKDROP_CLASS} />
			<DialogContent
				className={CONTENT_CLASS}
				initialFocus={() => turnRef.current}
				data-lenis-prevent
				onClick={(event) => {
					// The empty space round the card belongs to the backdrop.
					if (event.target === event.currentTarget) onOpenChange(false);
				}}
			>
				<ViewerBody
					card={card}
					handle={handle}
					upgradedFrom={upgradedFrom}
					turnRef={turnRef}
					onClose={() => onOpenChange(false)}
				/>
			</DialogContent>
		</Dialog>
	);
}

/** Mounted with the dialog, so each opening starts on the current card. */
function ViewerBody({
	card,
	handle,
	upgradedFrom,
	turnRef,
	onClose,
}: {
	card: CinemaCardData;
	handle: string | null;
	upgradedFrom: CinemaCardLevelId | null;
	/** Takes focus when the viewer opens. */
	turnRef: RefObject<HTMLButtonElement | null>;
	onClose: () => void;
}) {
	const stageRef = useRef<CinemaCardStageHandle>(null);
	const current = currentCinemaCardLevel(card)?.id ?? "ticket";
	const [picked, setPicked] = useState<CinemaCardLevelId>(current);
	const [backUp, setBackUp] = useState(false);
	const back = useMemo(() => ({ handle, card }), [handle, card]);
	const level = card.levels.find(({ id }) => id === picked);
	const material = CINEMA_CARD_MATERIALS[picked];
	const reachedAt = level?.reachedAt;

	return (
		<>
			<CinemaCardStage
				ref={stageRef}
				id={picked}
				upgradedFrom={upgradedFrom}
				back={back}
				backUp={backUp}
				onFace={setBackUp}
			/>
			<div className="pointer-events-none relative text-center">
				<DialogTitle className="font-semibold text-2xl text-white tracking-tight">
					{material.name}
				</DialogTitle>
				<p className="mt-1 text-sm text-white/65 tabular-nums">
					{reachedAt
						? `${formatFilms(level.films)}, reached ${formatDate(new Date(reachedAt), { timeZone: "UTC" })}`
						: level
							? `${formatFilms(level.films - card.films)} to go`
							: null}
				</p>
			</div>
			<ul
				className="relative flex w-full max-w-lg justify-center gap-2 sm:gap-3"
				aria-label="Card levels"
			>
				{card.levels.map(({ id, films }) => {
					const isReached = card.films >= films;
					return (
						<li key={id} className="min-w-0 flex-1">
							<button
								type="button"
								aria-pressed={id === picked}
								aria-label={`${CINEMA_CARD_MATERIALS[id].name}, ${formatFilms(films)}${isReached ? "" : ", not reached yet"}`}
								onClick={() => {
									if (id === picked) return;
									setBackUp(false);
									setPicked(id);
								}}
								className="group block w-full cursor-pointer rounded-xl py-2 outline-none focus-visible:ring-2 focus-visible:ring-white/70"
							>
								<CinemaCardStill
									id={id}
									className={cn(
										"transition-[opacity,scale] duration-200 ease-out motion-reduce:transition-none",
										id === picked
											? "scale-105"
											: "scale-90 [@media(hover:hover)]:group-hover:scale-95",
										!isReached && "opacity-35 grayscale",
									)}
								/>
								<span
									className={cn(
										"mt-1.5 block text-center text-xs tabular-nums",
										id === picked ? "text-white" : "text-white/55",
									)}
								>
									{films.toLocaleString("en-US")}
								</span>
							</button>
						</li>
					);
				})}
			</ul>
			<div className="relative flex items-center gap-2">
				<button
					ref={turnRef}
					type="button"
					onClick={() => stageRef.current?.turn()}
					className={cn(BUTTON_CLASS, "h-11 min-w-28 px-5")}
				>
					Turn over
				</button>
				<button
					type="button"
					aria-label="Close"
					onClick={onClose}
					className={cn(BUTTON_CLASS, "size-11")}
				>
					<XmarkGlyph18 aria-hidden className="size-4" />
				</button>
			</div>
		</>
	);
}
