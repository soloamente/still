"use client";

import IconAwardFill from "@still/ui/icons/award-fill";
import { cn } from "@still/ui/lib/utils";
import { useState } from "react";

import { GameLaurelHero } from "@/components/games/game-laurel-hero";
import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { GAME_DETAIL_SECTION } from "@/lib/game-detail-sections";
import type { GameAwardEntry } from "@/lib/game-extras-client";

/** Better-known ceremonies lead when win counts tie. */
const CEREMONY_RANK = [
	"the game awards",
	"british academy games",
	"bafta",
	"d.i.c.e.",
	"game developers choice",
	"golden joystick",
	"steam award",
	"independent games festival",
	"indie game awards",
];

function ceremonyRank(name: string): number {
	const key = name.toLowerCase();
	const index = CEREMONY_RANK.findIndex((entry) => key.includes(entry));
	return index === -1 ? CEREMONY_RANK.length : index;
}

/** The award to headline: a Game of the Year if there is one, else the top win. */
function headlineAward(
	awards: readonly GameAwardEntry[],
): GameAwardEntry | null {
	const wins = awards.filter((award) => award.status === "won");
	const pool = [...(wins.length ? wins : awards)].sort(
		(a, b) => ceremonyRank(a.ceremony) - ceremonyRank(b.ceremony),
	);
	// A Game of the Year from the best-known ceremony beats any other win.
	return (
		pool.find((award) => /game of the year/i.test(award.category ?? "")) ??
		pool[0] ??
		null
	);
}

const CARD_VISIBLE = 3;
const CEREMONIES_VISIBLE = 3;

function StatusChip({ status }: { status: GameAwardEntry["status"] }) {
	return status === "won" ? (
		<span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-foreground px-2.5 font-semibold text-[0.6875rem] text-background uppercase tracking-wide">
			<IconAwardFill size="12px" aria-hidden />
			Won
		</span>
	) : (
		<span className="inline-flex h-6 shrink-0 items-center rounded-full bg-card px-2.5 font-medium text-[0.6875rem] text-foreground/75 uppercase tracking-wide">
			Nominee
		</span>
	);
}

function CeremonyCard({
	name,
	awards,
}: {
	name: string;
	awards: readonly GameAwardEntry[];
}) {
	const [expanded, setExpanded] = useState(false);
	const wins = awards.filter((award) => award.status === "won").length;
	const nominations = awards.length - wins;
	const shown = expanded ? awards : awards.slice(0, CARD_VISIBLE);
	const tally = [
		wins ? `${wins} ${wins === 1 ? "win" : "wins"}` : null,
		nominations
			? `${nominations} ${nominations === 1 ? "nomination" : "nominations"}`
			: null,
	]
		.filter(Boolean)
		.join(" · ");
	return (
		<li className="mb-8 flex min-w-0 break-inside-avoid flex-col items-center gap-4 text-center sm:mb-10">
			<div>
				<h3 className="text-balance font-semibold text-base text-foreground leading-snug">
					{name}
				</h3>
				<p className="mt-0.5 text-muted-foreground text-sm">{tally}</p>
			</div>
			<ul className="flex flex-col gap-3">
				{shown.map((award) => (
					<li
						key={`${award.category ?? ""}:${award.year ?? ""}:${award.status}`}
						className="flex flex-col items-center gap-1.5"
					>
						<StatusChip status={award.status} />
						<div className="min-w-0">
							<p className="text-pretty text-foreground text-sm leading-snug">
								{award.category ?? name}
							</p>
							{award.year ? (
								<p className="text-muted-foreground text-xs tabular-nums">
									{award.year}
								</p>
							) : null}
						</div>
					</li>
				))}
			</ul>
			{awards.length > CARD_VISIBLE ? (
				<button
					type="button"
					onClick={() => setExpanded((prev) => !prev)}
					aria-expanded={expanded}
					className="rounded-full px-3 py-1 font-medium text-muted-foreground text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:text-foreground"
				>
					{expanded ? "Show less" : `+${awards.length - CARD_VISIBLE} more`}
				</button>
			) : null}
		</li>
	);
}

export function GameAwardsSection({
	awards: allAwards,
}: {
	awards: readonly GameAwardEntry[];
}) {
	const [showAll, setShowAll] = useState(false);
	if (!allAwards.length) return null;
	const headline = headlineAward(allAwards);
	const byCeremony = new Map<string, GameAwardEntry[]>();
	for (const award of allAwards) {
		byCeremony.set(award.ceremony, [
			...(byCeremony.get(award.ceremony) ?? []),
			award,
		]);
	}
	const winsOf = (list: readonly GameAwardEntry[]) =>
		list.filter((award) => award.status === "won").length;
	const ceremonies = [...byCeremony.entries()].sort(
		([nameA, a], [nameB, b]) =>
			ceremonyRank(nameA) - ceremonyRank(nameB) ||
			winsOf(b) - winsOf(a) ||
			b.length - a.length,
	);
	const shownCeremonies = showAll
		? ceremonies
		: ceremonies.slice(0, CEREMONIES_VISIBLE);
	const wins = winsOf(allAwards);
	const nominations = allAwards.length - wins;
	const headlineCaption = headline
		? `${headline.status === "won" ? "Winner" : "Nominee"}${headline.year ? ` · ${headline.year}` : ""}`
		: null;

	return (
		<MovieDetailBodySection id={GAME_DETAIL_SECTION.awards} title="Awards">
			<div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-10">
				{headline ? (
					<GameLaurelHero
						eyebrow={
							<>
								<IconAwardFill size="14px" aria-hidden />
								{headline.ceremony}
							</>
						}
						title={headline.category ?? headline.ceremony}
						caption={headlineCaption}
					/>
				) : null}
				<ul
					className="flex flex-wrap items-center justify-center gap-2"
					aria-label="Awards summary"
				>
					{wins ? (
						<li className="inline-flex h-9 items-center gap-1.5 rounded-full bg-foreground px-4 font-semibold text-background text-sm">
							<IconAwardFill size="14px" aria-hidden />
							{wins} {wins === 1 ? "win" : "wins"}
						</li>
					) : null}
					{nominations ? (
						<li className="inline-flex h-9 items-center rounded-full bg-background px-4 font-medium text-foreground text-sm">
							{nominations} {nominations === 1 ? "nomination" : "nominations"}
						</li>
					) : null}
					<li className="inline-flex h-9 items-center rounded-full bg-background px-4 font-medium text-muted-foreground text-sm">
						{ceremonies.length}{" "}
						{ceremonies.length === 1 ? "ceremony" : "ceremonies"}
					</li>
				</ul>
				<ul
					className={cn(
						"w-full columns-1 gap-8 sm:gap-10",
						ceremonies.length === 1 && "max-w-md",
						ceremonies.length === 2 && "max-w-3xl sm:columns-2",
						ceremonies.length >= 3 && "sm:columns-2 lg:columns-3",
					)}
				>
					{shownCeremonies.map(([name, awards]) => (
						<CeremonyCard key={name} name={name} awards={awards} />
					))}
				</ul>
				{ceremonies.length > CEREMONIES_VISIBLE ? (
					<DetailMotionButton
						type="button"
						aria-expanded={showAll}
						onClick={() => setShowAll((prev) => !prev)}
						className={cn(
							"inline-flex items-center justify-center rounded-full bg-background px-5 py-2.5 font-medium text-foreground text-sm",
							"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
							DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
						)}
					>
						{showAll
							? "Show fewer ceremonies"
							: `Show all ${ceremonies.length} ceremonies`}
					</DetailMotionButton>
				) : null}
			</div>
		</MovieDetailBodySection>
	);
}
