import IconAwardFill from "@still/ui/icons/award-fill";
import { cn } from "@still/ui/lib/utils";

import { FestivalRecognitionIcon } from "@/components/movie/festival-recognition-icon";
import {
	type FestivalAchievementStatus,
	groupFestivalDetailLines,
	parseFestivalAchievementDetail,
} from "@/lib/festival-recognition-lines";
import type { FestivalRecognitionEntry } from "@/lib/movie-festival-recognition";

/** Achievements listed per card before “+N more” (the drawer has the full list). */
const CARD_ACHIEVEMENT_MAX = 4;

type Achievement = {
	key: string;
	year: string | null;
	status: FestivalAchievementStatus | null;
	label: string | null;
};

type FestivalCard = {
	entry: FestivalRecognitionEntry;
	achievements: Achievement[];
	wins: number;
	nominations: number;
};

function statusRank(status: FestivalAchievementStatus | null): number {
	if (status === "won") return 0;
	if (status === null) return 1;
	return 2;
}

function buildFestivalCard(entry: FestivalRecognitionEntry): FestivalCard {
	const achievements = groupFestivalDetailLines(entry.lines)
		.map((group, i): Achievement => {
			const parsed = group.detail
				? parseFestivalAchievementDetail(group.detail)
				: { status: null, label: "" };
			return {
				key: `${entry.id}:${i}`,
				year: group.year,
				status: parsed.status,
				label: parsed.label.trim() || null,
			};
		})
		// Wins first, then plain lines, then nominations — stable within each band.
		.sort((a, b) => statusRank(a.status) - statusRank(b.status));

	return {
		entry,
		achievements,
		wins: achievements.filter((a) => a.status === "won").length,
		nominations: achievements.filter((a) => a.status === "nominated").length,
	};
}

function pluralize(count: number, one: string, many: string): string {
	return `${count} ${count === 1 ? one : many}`;
}

function cardTally(card: FestivalCard): string | null {
	const bits: string[] = [];
	if (card.wins > 0) bits.push(pluralize(card.wins, "win", "wins"));
	if (card.nominations > 0) {
		bits.push(pluralize(card.nominations, "nomination", "nominations"));
	}
	return bits.length ? bits.join(" · ") : null;
}

function AchievementStatusChip({
	status,
}: {
	status: FestivalAchievementStatus | null;
}) {
	if (status === "won") {
		return (
			<span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-foreground px-2.5 font-semibold text-[0.6875rem] text-background uppercase tracking-wide">
				<IconAwardFill size="12px" aria-hidden />
				Won
			</span>
		);
	}
	if (status === "nominated") {
		return (
			<span className="inline-flex h-6 shrink-0 items-center rounded-full bg-card px-2.5 font-medium text-[0.6875rem] text-foreground/75 uppercase tracking-wide">
				Nominee
			</span>
		);
	}
	return null;
}

/**
 * Awards & festivals — one raised card per festival or award body: its mark,
 * a wins / nominations tally, then each achievement as a status chip (Won is
 * the inverted pill, Nominee the quiet one), the category, and the year.
 * Cards with wins lead. A summary row counts everything at a glance.
 */
export function FestivalRecognitionGrid({
	entries,
	className,
}: {
	entries: FestivalRecognitionEntry[];
	className?: string;
}) {
	if (!entries.length) return null;

	const cards = entries
		.map(buildFestivalCard)
		.sort(
			(a, b) =>
				b.wins - a.wins || b.achievements.length - a.achievements.length,
		);
	const totalWins = cards.reduce((sum, card) => sum + card.wins, 0);
	const totalNominations = cards.reduce(
		(sum, card) => sum + card.nominations,
		0,
	);

	return (
		<div
			className={cn("mx-auto flex w-full max-w-5xl flex-col gap-8", className)}
		>
			<ul
				className="flex flex-wrap items-center justify-center gap-2"
				aria-label="Recognition summary"
			>
				{totalWins > 0 ? (
					<li className="inline-flex h-9 items-center gap-1.5 rounded-full bg-foreground px-4 font-semibold text-background text-sm">
						<IconAwardFill size="14px" aria-hidden />
						{pluralize(totalWins, "win", "wins")}
					</li>
				) : null}
				{totalNominations > 0 ? (
					<li className="inline-flex h-9 items-center rounded-full bg-background px-4 font-medium text-foreground text-sm">
						{pluralize(totalNominations, "nomination", "nominations")}
					</li>
				) : null}
				<li className="inline-flex h-9 items-center rounded-full bg-background px-4 font-medium text-muted-foreground text-sm">
					{pluralize(cards.length, "festival or award", "festivals & awards")}
				</li>
			</ul>

			<ul
				// Wrapping flex (not grid) so a short last row stays centered.
				className="flex flex-wrap justify-center gap-3 sm:gap-4"
				aria-label="Festival and award recognition"
			>
				{cards.map((card) => {
					const shown = card.achievements.slice(0, CARD_ACHIEVEMENT_MAX);
					const hidden = card.achievements.length - shown.length;
					const tally = cardTally(card);
					return (
						<li
							key={card.entry.id}
							className={cn(
								"flex w-full min-w-0 flex-col gap-4 rounded-3xl bg-background p-5 text-left sm:w-[calc((100%-1rem)/2)] sm:p-6",
								cards.length >= 3 && "lg:w-[calc((100%-2rem)/3)]",
							)}
						>
							<div className="flex items-center gap-4">
								<FestivalRecognitionIcon
									icon={card.entry.icon}
									className="h-10 w-16 justify-start sm:h-10 sm:w-16 [&_svg]:max-h-8"
								/>
								<div className="min-w-0">
									<h3 className="text-balance font-semibold text-base text-foreground leading-snug">
										{card.entry.title}
									</h3>
									{tally ? (
										<p className="mt-0.5 text-muted-foreground text-sm">
											{tally}
										</p>
									) : null}
								</div>
							</div>

							{shown.length ? (
								<ul className="flex flex-col gap-3">
									{shown.map((achievement) => (
										<li
											key={achievement.key}
											className="flex items-start gap-3"
										>
											<AchievementStatusChip status={achievement.status} />
											<div className="min-w-0 flex-1">
												{achievement.label ? (
													<p className="text-pretty text-foreground text-sm leading-snug">
														{achievement.label}
													</p>
												) : null}
												{achievement.year ? (
													<p className="text-muted-foreground text-xs tabular-nums leading-snug">
														{achievement.year}
													</p>
												) : null}
											</div>
										</li>
									))}
								</ul>
							) : null}

							{hidden > 0 ? (
								<p className="mt-auto text-muted-foreground text-xs">
									+{hidden} more in the full list
								</p>
							) : null}
						</li>
					);
				})}
			</ul>
		</div>
	);
}
