"use client";

import { DisplayHeading } from "@still/ui/components/display-heading";
import { MonoLabel } from "@still/ui/components/mono-label";
import { cn } from "@still/ui/lib/utils";
import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { openPersonFilmography } from "@/components/movie/person-filmography-drawer";
import type {
	GameCastEntry,
	GameCredits,
	GameCrewEntry,
} from "@/lib/game-media-credits-client";
import {
	arcRowVisualForSlot,
	CAST_CREW_ARC_COLUMN_BLEED_CLASSNAME,
	CAST_CREW_ARC_EDGE_OFFSET_PX,
	CAST_CREW_ARC_MOBILE_CURVE_SCALE,
	CAST_CREW_ARC_MOBILE_EDGE_OFFSET_PX,
	CAST_CREW_ARC_MOBILE_SLOT_COUNT,
	CAST_CREW_ARC_SLOT_COUNT,
	reorderForCenterArc,
	sliceArcCenterCards,
} from "@/lib/movie-cast-crew-arc";

type ArcCard = {
	key: string;
	title: string;
	subtitle: string | null;
	imageUrl: string | null;
	badgeUrl: string | null;
	tmdbPersonId: number | null;
	personName: string | null;
};

const CREW_LABEL: Record<GameCrewEntry["role"], string> = {
	director: "Director",
	writer: "Writer",
	composer: "Composer",
	designer: "Designer",
	producer: "Producer",
};

function castCard(entry: GameCastEntry): ArcCard {
	return {
		// A character can have several performers (voice + mocap, or both V voices).
		key: `cast-${entry.character}-${entry.actor?.name ?? ""}`,
		title: entry.character,
		subtitle: entry.actor?.name ?? null,
		// Character art first; the actor's photo stands in when IGDB has none.
		imageUrl: entry.characterImageUrl ?? entry.actor?.imageUrl ?? null,
		badgeUrl: entry.characterImageUrl ? (entry.actor?.imageUrl ?? null) : null,
		tmdbPersonId: entry.actor?.tmdbPersonId ?? null,
		personName: entry.actor?.name ?? null,
	};
}

function crewCard(entry: GameCrewEntry): ArcCard {
	return {
		key: `crew-${entry.role}-${entry.name}`,
		title: entry.name,
		subtitle: CREW_LABEL[entry.role],
		imageUrl: entry.imageUrl,
		badgeUrl: null,
		tmdbPersonId: entry.tmdbPersonId,
		personName: entry.name,
	};
}

/** Match Tailwind `sm` — fewer arc slots below it (same rule as the movie arc). */
function useSlotLimit(): number {
	const [limit, setLimit] = useState(CAST_CREW_ARC_MOBILE_SLOT_COUNT);
	useEffect(() => {
		const mq = window.matchMedia("(min-width: 640px)");
		const sync = () =>
			setLimit(
				mq.matches ? CAST_CREW_ARC_SLOT_COUNT : CAST_CREW_ARC_MOBILE_SLOT_COUNT,
			);
		sync();
		mq.addEventListener("change", sync);
		return () => mq.removeEventListener("change", sync);
	}, []);
	return limit;
}

function ArcCardBody({ card }: { card: ArcCard }) {
	return (
		<div className="relative aspect-3/4 overflow-hidden rounded-[1.5rem] bg-card sm:rounded-[1.85rem] lg:rounded-[2rem]">
			{card.imageUrl ? (
				// biome-ignore lint/performance/noImgElement: IGDB/Commons portraits render unoptimized (Commons redirects).
				<img
					src={card.imageUrl}
					alt=""
					loading="lazy"
					className="size-full object-cover"
				/>
			) : null}
			<div
				aria-hidden
				className="absolute inset-0 bg-linear-to-t from-black/75 via-black/10 to-transparent"
			/>
			{card.badgeUrl ? (
				// biome-ignore lint/performance/noImgElement: same as above.
				<img
					src={card.badgeUrl}
					alt=""
					loading="lazy"
					className="absolute top-2 right-2 size-8 rounded-full object-cover sm:size-9"
				/>
			) : null}
			<div className="absolute inset-x-0 bottom-0 px-2 pb-2 text-center">
				<p className="line-clamp-1 font-semibold text-[11px] text-white leading-tight sm:text-xs">
					{card.title}
				</p>
				{card.subtitle ? (
					<p className="mt-0.5 line-clamp-1 text-[10px] text-white/65 leading-tight sm:text-[11px]">
						{card.subtitle}
					</p>
				) : null}
			</div>
		</div>
	);
}

function ArcRow({ cards, row }: { cards: ArcCard[]; row: "cast" | "crew" }) {
	const slotLimit = useSlotLimit();
	const ordered = useMemo(
		() => reorderForCenterArc(cards, CAST_CREW_ARC_SLOT_COUNT),
		[cards],
	);
	const visible = useMemo(
		() => sliceArcCenterCards(ordered, slotLimit),
		[ordered, slotLimit],
	);
	const curveScale =
		slotLimit < CAST_CREW_ARC_SLOT_COUNT ? CAST_CREW_ARC_MOBILE_CURVE_SCALE : 1;
	return (
		<ul
			className={cn(
				"flex w-full justify-center gap-1 sm:px-3 lg:gap-1.5 lg:px-4",
				row === "cast"
					? "items-start pb-[var(--cast-crew-arc-edge)]"
					: "items-end pt-[var(--cast-crew-arc-edge)]",
			)}
			aria-label={row === "cast" ? "Cast" : "Crew"}
		>
			{visible.map((card, slot) => {
				const { translateY } = arcRowVisualForSlot(slot, visible.length, row);
				const personId = card.tmdbPersonId;
				return (
					<li
						key={card.key}
						className="relative w-[clamp(4.25rem,17vw,5.75rem)] shrink-0 sm:w-[clamp(3.75rem,6.8vw,7.25rem)] lg:w-[clamp(4.25rem,7.2vw,8.5rem)]"
						style={{
							transform: translateY
								? `translateY(${translateY * curveScale}px)`
								: undefined,
						}}
					>
						{personId != null ? (
							<button
								type="button"
								className="block w-full text-left"
								aria-label={`${card.title}${card.subtitle ? `, ${card.subtitle}` : ""}`}
								onClick={() =>
									openPersonFilmography({
										personId,
										name: card.personName ?? card.title,
										profilePath: null,
										roleHint:
											row === "cast"
												? card.title
												: (card.subtitle ?? undefined),
									})
								}
							>
								<ArcCardBody card={card} />
							</button>
						) : (
							<ArcCardBody card={card} />
						)}
					</li>
				);
			})}
		</ul>
	);
}

/** Who plays whom: character cards on the movie arc, actor face as a corner badge; crew arc below. */
export function GameCastArc({ credits }: { credits: GameCredits }) {
	const cast = useMemo(() => credits.cast.map(castCard), [credits.cast]);
	const crew = useMemo(() => credits.crew.map(crewCard), [credits.crew]);
	if (!cast.length && !crew.length) return null;
	return (
		<section className="flex flex-col items-center gap-8 pt-2 pb-4">
			<div className="flex flex-col items-center gap-2 text-center">
				<MonoLabel>Cast &amp; crew</MonoLabel>
				<DisplayHeading className="text-3xl sm:text-4xl">
					Who plays whom
				</DisplayHeading>
			</div>
			<div
				className={cn(
					"relative flex flex-col items-center gap-5 [--cast-crew-arc-edge:var(--cast-crew-arc-edge-mobile)] sm:gap-3 sm:[--cast-crew-arc-edge:var(--cast-crew-arc-edge-desktop)]",
					CAST_CREW_ARC_COLUMN_BLEED_CLASSNAME,
				)}
				style={
					{
						"--cast-crew-arc-edge-mobile": `${CAST_CREW_ARC_MOBILE_EDGE_OFFSET_PX}px`,
						"--cast-crew-arc-edge-desktop": `${CAST_CREW_ARC_EDGE_OFFSET_PX}px`,
					} as CSSProperties
				}
			>
				{cast.length ? <ArcRow cards={cast} row="cast" /> : null}
				{crew.length ? <ArcRow cards={crew} row="crew" /> : null}
			</div>
		</section>
	);
}
