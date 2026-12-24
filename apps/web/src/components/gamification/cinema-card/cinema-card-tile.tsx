"use client";

import { useState } from "react";

import { CinemaCardStill } from "@/components/gamification/cinema-card/cinema-card-still";
import { CinemaCardViewer } from "@/components/gamification/cinema-card/cinema-card-viewer";
import {
	CINEMA_CARD_MATERIALS,
	type CinemaCardData,
	currentCinemaCardLevel,
	formatFilms,
} from "@/lib/cinema-card/levels";

/** The card among the badges on a profile. Nothing before the first film. */
export function CinemaCardTile({
	card,
	handle,
}: {
	card: CinemaCardData;
	handle: string;
}) {
	const [open, setOpen] = useState(false);
	const level = currentCinemaCardLevel(card);
	if (!level) return null;
	const { name, noun } = CINEMA_CARD_MATERIALS[level.id];

	return (
		<li className="flex w-22 shrink-0 flex-col items-center gap-1 overflow-visible text-center">
			<button
				type="button"
				onClick={() => setOpen(true)}
				aria-label={`${noun}, ${formatFilms(card.films)}. Open it`}
				className="grid h-[5.25rem] w-full cursor-pointer place-items-center rounded-xl outline-none transition-transform duration-200 ease-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none [@media(hover:hover)]:hover:-rotate-3 [@media(hover:hover)]:hover:scale-[1.05]"
			>
				<CinemaCardStill id={level.id} />
			</button>
			<span className="text-balance text-[11px] text-muted-foreground leading-snug">
				{name}
			</span>
			<CinemaCardViewer
				open={open}
				onOpenChange={setOpen}
				card={card}
				handle={handle}
			/>
		</li>
	);
}
