import { ArrowUpRightGlyph18 } from "@still/ui/icons/nucleo-ui/ArrowUpRightGlyph18";
import { cn } from "@still/ui/lib/utils";
import type { ReactNode } from "react";

import { GameLaurelHero } from "@/components/games/game-laurel-hero";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { GAME_DETAIL_SECTION } from "@/lib/game-detail-sections";
import type { GameDetailExtras } from "@/lib/game-extras-client";

function OutboundPill({
	href,
	children,
}: {
	href: string;
	children: ReactNode;
}) {
	return (
		<a
			href={href}
			target="_blank"
			rel="noopener noreferrer"
			className="inline-flex h-10 items-center gap-1.5 rounded-full bg-background px-5 font-medium text-foreground text-sm transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card [@media(hover:hover)]:hover:opacity-80"
		>
			{children}
			<ArrowUpRightGlyph18 className="size-3.5" aria-hidden />
		</a>
	);
}

function formatCount(value: number): string {
	return value.toLocaleString("en-US");
}

function metascoreVerdict(score: number): string {
	if (score >= 90) return "Universal acclaim";
	if (score >= 75) return "Generally favorable";
	if (score >= 50) return "Mixed or average";
	return "Generally unfavorable";
}

function ScoreCard({
	label,
	value,
	detail,
}: {
	label: string;
	value: string;
	detail: string;
}) {
	return (
		<li className="flex min-w-0 flex-col items-center gap-1 rounded-3xl bg-background px-5 py-6 text-center">
			<p className="font-medium text-[0.6875rem] text-muted-foreground uppercase tracking-wide">
				{label}
			</p>
			<p className="text-balance font-semibold text-2xl text-foreground tabular-nums tracking-tight">
				{value}
			</p>
			<p className="text-muted-foreground text-xs">{detail}</p>
		</li>
	);
}

export function GameCriticsSection({ extras }: { extras: GameDetailExtras }) {
	const { metacritic, critics, players, steam } = extras.critics;
	if (!metacritic && !critics && !players && !steam) return null;

	const hero = metacritic
		? {
				eyebrow: "Metacritic",
				title: metacritic.score,
				caption: metascoreVerdict(metacritic.score),
				href: metacritic.url,
			}
		: critics
			? {
					eyebrow: "Critic score",
					title: critics.score,
					caption: `Average of ${formatCount(critics.count)} press reviews`,
					href: null,
				}
			: null;

	const cards: { label: string; value: string; detail: string }[] = [];
	if (critics && metacritic) {
		cards.push({
			label: "Critics",
			value: String(critics.score),
			detail: `${formatCount(critics.count)} press reviews`,
		});
	}
	if (players) {
		cards.push({
			label: "Players",
			value: String(players.score),
			detail: `${formatCount(players.count)} ratings`,
		});
	}
	if (steam) {
		cards.push({
			label: "Steam reviews",
			value: steam.label,
			detail: `${steam.positivePercent}% of ${formatCount(steam.total)} positive`,
		});
	}

	return (
		<MovieDetailBodySection
			id={GAME_DETAIL_SECTION.critics}
			title="What critics say"
		>
			<div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-10">
				{hero ? (
					<GameLaurelHero
						eyebrow={hero.eyebrow}
						title={<span className="tabular-nums">{hero.title}</span>}
						caption={hero.caption}
						action={
							hero.href ? (
								<OutboundPill href={hero.href}>Read the reviews</OutboundPill>
							) : null
						}
					/>
				) : null}
				{cards.length ? (
					<ul
						className={cn(
							"grid w-full grid-cols-1 gap-3 sm:gap-4",
							cards.length === 2 && "sm:grid-cols-2",
							cards.length >= 3 && "sm:grid-cols-3",
						)}
					>
						{cards.map((card) => (
							<ScoreCard key={card.label} {...card} />
						))}
					</ul>
				) : null}
			</div>
		</MovieDetailBodySection>
	);
}
