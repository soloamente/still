"use client";

import { cn } from "@still/ui/lib/utils";
import { useState } from "react";

import { CinemaCardStill } from "@/components/gamification/cinema-card/cinema-card-still";
import { CinemaCardViewer } from "@/components/gamification/cinema-card/cinema-card-viewer";
import {
	CINEMA_CARD_MATERIALS,
	type CinemaCardData,
	cinemaCardNextLine,
	cinemaCardProgress,
	currentCinemaCardLevel,
	formatFilms,
} from "@/lib/cinema-card/levels";

/** Top of Achievements → Badges: the card, films seen, and the way to the next one. */
export function CinemaCardSection({
	card,
	handle,
}: {
	card: CinemaCardData;
	handle: string | null;
}) {
	const [open, setOpen] = useState(false);
	const level = currentCinemaCardLevel(card);
	const id = level?.id ?? "ticket";
	const nextLine = cinemaCardNextLine(card);
	const progress = cinemaCardProgress(card);

	return (
		<section
			aria-labelledby="cinema-card-name"
			className="mx-auto flex w-full max-w-xs flex-col items-center gap-4 text-center"
		>
			<button
				type="button"
				onClick={() => setOpen(true)}
				aria-label={`Open your ${CINEMA_CARD_MATERIALS[id].noun}`}
				className="w-full cursor-pointer rounded-2xl outline-none transition-transform duration-200 ease-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-card active:scale-[0.98] motion-reduce:transition-none [@media(hover:hover)]:hover:-rotate-2 [@media(hover:hover)]:hover:scale-[1.02]"
			>
				<CinemaCardStill
					id={id}
					className={cn(!level && "opacity-35 grayscale")}
				/>
			</button>
			<div>
				<h3
					id="cinema-card-name"
					className="font-semibold text-foreground text-lg tracking-tight"
				>
					{CINEMA_CARD_MATERIALS[id].name}
				</h3>
				<p className="mt-0.5 text-muted-foreground text-sm tabular-nums">
					{level
						? [formatFilms(card.films), nextLine].filter(Boolean).join(", ")
						: "Log your first film to get your ticket."}
				</p>
			</div>
			{nextLine && level ? (
				<div
					aria-hidden
					className="h-1.5 w-full overflow-hidden rounded-full bg-background"
				>
					<div
						className="h-full origin-left rounded-full bg-foreground"
						style={{ transform: `scaleX(${progress})` }}
					/>
				</div>
			) : null}
			<CinemaCardViewer
				open={open}
				onOpenChange={setOpen}
				card={card}
				handle={handle}
			/>
		</section>
	);
}
