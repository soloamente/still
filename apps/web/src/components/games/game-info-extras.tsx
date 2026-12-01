"use client";

import { NumberedCards } from "@still/ui/components/numbered-cards";
import IconAwardFill from "@still/ui/icons/award-fill";
import IconPatronScoreLeafLeft from "@still/ui/icons/patron-score-leaf-left";
import IconPatronScoreLeafRight from "@still/ui/icons/patron-score-leaf-right";
import { cn } from "@still/ui/lib/utils";
import {
	ArrowUpRight,
	Eye,
	Gamepad2,
	Globe,
	Handshake,
	MonitorSmartphone,
	User,
	Users,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { PosterSampledScrim } from "@/components/movie/poster-sampled-scrim";
import type {
	GameAwardEntry,
	GameDetailExtras,
	GameRelatedGame,
} from "@/lib/game-extras-client";

/* ------------------------------------------------------------------ */
/* Shared                                                              */
/* ------------------------------------------------------------------ */

const LAUREL_CLASS = "h-16 w-auto shrink-0 text-foreground/45 sm:h-20";

/** Mobbin-awards headline: laurels around a small label, big title, quiet caption. */
function LaurelHero({
	eyebrow,
	title,
	caption,
	action,
}: {
	eyebrow: ReactNode;
	title: ReactNode;
	caption?: ReactNode;
	action?: ReactNode;
}) {
	return (
		<div className="flex flex-col items-center text-center">
			<div className="flex items-center gap-3 sm:gap-5">
				<IconPatronScoreLeafLeft className={LAUREL_CLASS} aria-hidden />
				<div className="flex min-w-0 flex-col items-center">
					<p className="flex items-center gap-1.5 font-medium text-muted-foreground text-sm">
						{eyebrow}
					</p>
					<div className="mt-1 text-balance font-semibold text-4xl text-foreground tracking-tight sm:text-5xl">
						{title}
					</div>
				</div>
				<IconPatronScoreLeafRight className={LAUREL_CLASS} aria-hidden />
			</div>
			{caption ? (
				<p className="mt-3 max-w-md text-balance text-muted-foreground text-sm leading-relaxed">
					{caption}
				</p>
			) : null}
			{action ? <div className="mt-5">{action}</div> : null}
		</div>
	);
}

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
			className="inline-flex h-10 items-center gap-1.5 rounded-full bg-background px-5 font-medium text-foreground text-sm transition-opacity [@media(hover:hover)]:hover:opacity-80"
		>
			{children}
			<ArrowUpRight className="size-4" aria-hidden />
		</a>
	);
}

function formatCount(value: number): string {
	return value.toLocaleString(undefined);
}

/* ------------------------------------------------------------------ */
/* How you play                                                        */
/* ------------------------------------------------------------------ */

function modeIcon(mode: string) {
	const key = mode.toLowerCase();
	if (key.includes("single")) return User;
	if (key.includes("co-op") || key.includes("cooperative")) return Handshake;
	if (key.includes("split")) return MonitorSmartphone;
	if (key.includes("mmo") || key.includes("massively")) return Globe;
	if (key.includes("multi") || key.includes("battle")) return Users;
	return Gamepad2;
}

function multiplayerLines(
	mp: NonNullable<GameDetailExtras["multiplayer"]>,
): string[] {
	const lines: string[] = [];
	if (mp.onlineCoop || mp.onlineMax) {
		const label = mp.onlineCoop ? "Online co-op" : "Online";
		lines.push(
			mp.onlineMax ? `${label} · up to ${mp.onlineMax} players` : label,
		);
	}
	if (mp.localCoop || mp.localMax) {
		const label = mp.localCoop ? "Couch co-op" : "Local multiplayer";
		lines.push(mp.localMax ? `${label} · up to ${mp.localMax} players` : label);
	}
	if (mp.splitscreen) lines.push("Split screen");
	if (mp.lanCoop) lines.push("LAN co-op");
	if (mp.campaignCoop) lines.push("Co-op campaign");
	if (mp.dropIn) lines.push("Drop-in, drop-out");
	return lines;
}

export function GameModesSection({ extras }: { extras: GameDetailExtras }) {
	const details = extras.multiplayer
		? multiplayerLines(extras.multiplayer)
		: [];
	if (!extras.modes.length && !details.length) return null;
	const singleOnly =
		extras.modes.length === 1 && /single/i.test(extras.modes[0] ?? "");
	return (
		<MovieDetailBodySection
			title="How you play"
			subtitle={singleOnly ? "Single player only — no multiplayer" : undefined}
		>
			<div className="mx-auto flex max-w-3xl flex-col items-center gap-4">
				<NumberedCards
					className="w-full"
					cards={extras.modes.map((mode) => {
						const Icon = modeIcon(mode);
						return {
							key: mode,
							title: mode,
							icon: (
								<Icon className="size-4 text-muted-foreground" aria-hidden />
							),
						};
					})}
				/>
				{details.length ? (
					<ul className="flex flex-wrap items-center justify-center gap-2">
						{details.map((line) => (
							<li
								key={line}
								className="rounded-full bg-background/60 px-4 py-1.5 text-foreground/85 text-sm"
							>
								{line}
							</li>
						))}
					</ul>
				) : null}
				{extras.perspectives.length ? (
					<p className="flex items-center gap-1.5 text-muted-foreground text-sm">
						<Eye className="size-4" aria-hidden />
						{extras.perspectives.join(" · ")}
					</p>
				) : null}
			</div>
		</MovieDetailBodySection>
	);
}

/* ------------------------------------------------------------------ */
/* Critics                                                             */
/* ------------------------------------------------------------------ */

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
		<MovieDetailBodySection title="What critics say">
			<div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-10">
				{hero ? (
					<LaurelHero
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

/* ------------------------------------------------------------------ */
/* Awards                                                              */
/* ------------------------------------------------------------------ */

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

const CARD_VISIBLE = 4;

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
		<li className="mb-3 flex min-w-0 break-inside-avoid flex-col gap-4 rounded-3xl bg-background p-5 text-left sm:mb-4 sm:p-6">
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
						className="flex items-start gap-3"
					>
						<StatusChip status={award.status} />
						<div className="min-w-0 flex-1">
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
					className="self-start rounded-full font-medium text-muted-foreground text-sm hover:text-foreground"
				>
					{expanded ? "Show less" : `+${awards.length - CARD_VISIBLE} more`}
				</button>
			) : null}
		</li>
	);
}

export function GameAwardsSection({ extras }: { extras: GameDetailExtras }) {
	if (!extras.awards.length) return null;
	const headline = headlineAward(extras.awards);
	const byCeremony = new Map<string, GameAwardEntry[]>();
	for (const award of extras.awards) {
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
	const wins = winsOf(extras.awards);
	const nominations = extras.awards.length - wins;
	const headlineCaption = headline
		? `${headline.status === "won" ? "Winner" : "Nominee"}${headline.year ? ` · ${headline.year}` : ""}`
		: null;

	return (
		<MovieDetailBodySection title="Awards">
			<div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-10">
				{headline ? (
					<LaurelHero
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
						"w-full columns-1 gap-3 sm:columns-2 sm:gap-4",
						ceremonies.length >= 3 && "lg:columns-3",
					)}
				>
					{ceremonies.map(([name, awards]) => (
						<CeremonyCard key={name} name={name} awards={awards} />
					))}
				</ul>
			</div>
		</MovieDetailBodySection>
	);
}

/* ------------------------------------------------------------------ */
/* Series and related games                                            */
/* ------------------------------------------------------------------ */

function PosterCard({
	game,
	badge,
	current = false,
}: {
	game: GameRelatedGame;
	badge?: string | null;
	current?: boolean;
}) {
	const body = (
		<>
			<div
				className={cn(
					"relative aspect-2/3 w-full overflow-hidden rounded-2xl bg-background transition-transform duration-200 ease-out",
					!current && "group-hover:-translate-y-1",
				)}
			>
				{game.coverUrl ? (
					<Image
						src={game.coverUrl}
						alt=""
						fill
						sizes="160px"
						className="object-cover"
						unoptimized
					/>
				) : (
					<span className="absolute inset-0 grid place-items-center px-2 text-center text-muted-foreground text-xs">
						No cover
					</span>
				)}
				{badge ? (
					/* Cast-card treatment: the cover's own colour fades up behind the label. */
					<PosterSampledScrim
						posterUrl={game.coverUrl}
						hideOnHover={false}
						className="px-3 pb-3 sm:px-3"
					>
						<span
							className={cn(
								"font-semibold text-white text-xs leading-tight [text-shadow:0_1px_8px_rgba(0,0,0,0.45)]",
								current && "text-sm",
							)}
						>
							{badge}
						</span>
					</PosterSampledScrim>
				) : null}
			</div>
			<p className="mt-2 line-clamp-2 text-pretty font-medium text-foreground text-sm leading-snug">
				{game.title}
			</p>
			<p className="text-muted-foreground text-xs tabular-nums">
				{game.year ?? "TBA"}
			</p>
		</>
	);
	const className = "group block w-32 shrink-0 snap-start sm:w-36";
	return current ? (
		<div className={className} aria-current="page">
			{body}
		</div>
	) : (
		<Link href={`/games/${game.igdbId}`} className={className}>
			{body}
		</Link>
	);
}

/**
 * Numbered main entries ("The Witcher", "The Witcher 2: …", "The Witcher IV")
 * as opposed to spin-offs that put a subtitle straight after the series name.
 */
function isMainlineSeriesTitle(title: string, seriesName: string): boolean {
	const normalize = (value: string) =>
		value
			.toLowerCase()
			.replace(/^the\s+/, "")
			.trim();
	const name = normalize(seriesName);
	const rest = normalize(title);
	if (!rest.startsWith(name)) return false;
	const tail = rest.slice(name.length).trim();
	if (!tail) return true;
	return /^(\d+|[ivx]+)\b/.test(tail);
}

function PosterRail({
	children,
	scrollToCurrent = false,
}: {
	children: ReactNode;
	scrollToCurrent?: boolean;
}) {
	const railRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!scrollToCurrent) return;
		const rail = railRef.current;
		const current = rail?.querySelector<HTMLElement>('[aria-current="page"]');
		if (!rail || !current) return;
		// Centre "this game" in the rail without scrolling the page.
		rail.scrollLeft =
			current.offsetLeft - rail.clientWidth / 2 + current.clientWidth / 2;
	}, [scrollToCurrent]);
	return (
		<div
			ref={railRef}
			className="flex snap-x gap-4 overflow-x-auto overscroll-x-contain px-1 pt-1 pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
		>
			{children}
		</div>
	);
}

export function GameSeriesSection({ extras }: { extras: GameDetailExtras }) {
	const series = extras.series;
	if (!series) return null;
	const currentIndex = series.games.findIndex((game) => game.isCurrent);
	// Previous / next only between main entries, not spin-offs released in between.
	const mainline = series.games
		.map((game, index) => ({ game, index }))
		.filter(({ game }) => isMainlineSeriesTitle(game.title, series.name));
	const mainPosition = mainline.findIndex(
		({ index }) => index === currentIndex,
	);
	const previousIndex =
		mainPosition > 0 ? mainline[mainPosition - 1]?.index : undefined;
	const nextIndex =
		mainPosition >= 0 ? mainline[mainPosition + 1]?.index : undefined;
	const badgeFor = (index: number): string | null => {
		if (index === currentIndex) return "This game";
		if (index === previousIndex) return "Previous game";
		if (index === nextIndex) return "Next game";
		return null;
	};
	return (
		<MovieDetailBodySection
			title={`The ${series.name.replace(/^the\s+/i, "")} series`}
			subtitle={`${series.games.length} games, oldest first`}
		>
			<div className="mx-auto w-full max-w-5xl">
				<PosterRail scrollToCurrent>
					{series.games.map((game, index) => (
						<PosterCard
							key={game.igdbId}
							game={game}
							badge={badgeFor(index)}
							current={game.isCurrent}
						/>
					))}
				</PosterRail>
			</div>
		</MovieDetailBodySection>
	);
}

const RELATED_GROUPS: {
	key: keyof GameDetailExtras["related"];
	title: string;
}[] = [
	{ key: "expansions", title: "Expansions" },
	{ key: "standalone", title: "Standalone expansions" },
	{ key: "dlcs", title: "DLC" },
	{ key: "remakes", title: "Remakes" },
	{ key: "remasters", title: "Remasters" },
];

/** Expansions, DLC, remakes and remasters; Steam DLC names when IGDB has none. */
export function GameRelatedSection({
	extras,
	steamDlcNames,
}: {
	extras: GameDetailExtras | null;
	steamDlcNames: readonly string[];
}) {
	const groups = extras
		? RELATED_GROUPS.map((group) => ({
				...group,
				games: extras.related[group.key],
			})).filter((group) => group.games.length > 0)
		: [];
	const total = groups.reduce((sum, group) => sum + group.games.length, 0);
	if (!groups.length && !steamDlcNames.length) return null;
	const subtitle = groups.length
		? `${total} related ${total === 1 ? "release" : "releases"}`
		: `${steamDlcNames.length} DLC on Steam`;
	return (
		<MovieDetailBodySection title="Expansions & more" subtitle={subtitle}>
			<div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
				{groups.length ? (
					groups.map((group) => (
						<div key={group.key} className="flex flex-col gap-3">
							<h3 className="px-1 font-semibold text-foreground text-sm">
								{group.title}
								<span className="ml-1.5 font-normal text-muted-foreground tabular-nums">
									{group.games.length}
								</span>
							</h3>
							<PosterRail>
								{group.games.map((game) => (
									<PosterCard key={game.igdbId} game={game} />
								))}
							</PosterRail>
						</div>
					))
				) : (
					<ul className="flex flex-wrap justify-center gap-2">
						{steamDlcNames.map((name) => (
							<li
								key={name}
								className="rounded-full bg-background px-4 py-2 text-foreground text-sm"
							>
								{name}
							</li>
						))}
					</ul>
				)}
			</div>
		</MovieDetailBodySection>
	);
}
