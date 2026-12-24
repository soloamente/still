"use client";

import { cn } from "@still/ui/lib/utils";
import {
	type CSSProperties,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { MissingArtworkPlaceholder } from "@/components/media/missing-artwork-placeholder";
import { DetailDrawerScrollBody } from "@/components/movie/detail-drawer-scroll-body";
import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import {
	DetailVaulNestedSheet,
	DetailVaulSheet,
} from "@/components/movie/detail-vaul-sheet";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { openPersonFilmography } from "@/components/movie/person-filmography-drawer";
import {
	PersonFilmographyDrawerLeading,
	PersonFilmographyDrawerTrailing,
} from "@/components/movie/person-filmography-drawer-trailing";
import { PersonFilmographyPanel } from "@/components/movie/person-filmography-panel";
import { SheetScrollScrims } from "@/components/movie/sheet-scroll-scrims";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { GAME_DETAIL_SECTION } from "@/lib/game-detail-sections";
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
import type { PersonFilmographySeed } from "@/lib/person-filmography";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";
import { useSheetScrollFades } from "@/lib/use-sheet-scroll-fades";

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

function filmographySeed(
	card: ArcCard,
	row: "cast" | "crew",
): PersonFilmographySeed | null {
	if (card.tmdbPersonId == null) return null;
	return {
		personId: card.tmdbPersonId,
		name: card.personName ?? card.title,
		profilePath: null,
		roleHint: row === "cast" ? card.title : (card.subtitle ?? undefined),
		roleKind: row === "cast" ? "cast" : "crew",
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
					src={tmdbCorsSrc(card.imageUrl)}
					crossOrigin={tmdbCrossOrigin(card.imageUrl)}
					alt=""
					loading="lazy"
					className="size-full object-cover"
				/>
			) : (
				<MissingArtworkPlaceholder
					variant="portrait"
					className="absolute inset-0 size-full"
				/>
			)}
			<div
				aria-hidden
				className="absolute inset-0 bg-linear-to-t from-black/75 via-black/10 to-transparent"
			/>
			{card.badgeUrl ? (
				// biome-ignore lint/performance/noImgElement: same as above.
				<img
					src={tmdbCorsSrc(card.badgeUrl)}
					crossOrigin={tmdbCrossOrigin(card.badgeUrl)}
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
								className={cn(
									"block w-full rounded-[1.5rem] text-left",
									FOCUS_RING_CLASS,
								)}
								aria-label={`${card.title}${card.subtitle ? `, ${card.subtitle}` : ""}`}
								onClick={() => {
									const seed = filmographySeed(card, row);
									if (seed) openPersonFilmography(seed);
								}}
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

const FOCUS_RING_CLASS =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

function ViewAllSection({
	label,
	cards,
	row,
	onSelect,
}: {
	label: string;
	cards: ArcCard[];
	row: "cast" | "crew";
	onSelect: (seed: PersonFilmographySeed) => void;
}) {
	if (!cards.length) return null;
	return (
		<div>
			<h3 className="mb-4 text-center font-medium text-foreground text-sm">
				{label}
				<span className="ml-2 text-muted-foreground tabular-nums">
					({cards.length})
				</span>
			</h3>
			<ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 sm:gap-4 md:grid-cols-5">
				{cards.map((card) => {
					const seed = filmographySeed(card, row);
					return (
						<li key={card.key} className="min-w-0">
							{seed ? (
								<button
									type="button"
									className={cn(
										"block w-full rounded-[1.5rem] text-left",
										FOCUS_RING_CLASS,
									)}
									aria-label={`${card.title}${card.subtitle ? `, ${card.subtitle}` : ""}`}
									onClick={() => onSelect(seed)}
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
		</div>
	);
}

/** Full cast & crew in the same sheet as film pages; people open their filmography nested. */
function GameCastCrewViewAllDrawer({
	title,
	cast,
	crew,
}: {
	title: string;
	cast: ArcCard[];
	crew: ArcCard[];
}) {
	const scrollRef = useRef<HTMLDivElement>(null);
	const [open, setOpen] = useState(false);
	const [personSeed, setPersonSeed] = useState<PersonFilmographySeed | null>(
		null,
	);
	// Nested panel-reported: whether the name heading is on screen.
	const [personNameVisible, setPersonNameVisible] = useState(true);
	const { showHeaderFade, showFooterFade } = useSheetScrollFades(
		scrollRef,
		open,
		`${title}:${cast.length}:${crew.length}`,
	);

	return (
		<DetailVaulSheet
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				if (!next) setPersonSeed(null);
			}}
			scrollLock={false}
			title={`Cast and crew of ${title}`}
			description={`Full cast and crew list for ${title}.`}
			trigger={
				<DetailMotionButton
					type="button"
					className={cn(
						"inline-flex items-center justify-center rounded-full bg-background px-5 py-2.5 font-medium text-foreground text-sm",
						"transition-colors duration-200 ease-out motion-reduce:transition-none",
						DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
						FOCUS_RING_CLASS,
					)}
				>
					View all
				</DetailMotionButton>
			}
		>
			<div className="relative isolate flex min-h-0 w-full flex-1 flex-col">
				<DetailDrawerScrollBody scrollRef={scrollRef}>
					<div className="mx-auto w-full max-w-4xl space-y-10">
						<div className="text-center">
							<p className="text-muted-foreground text-xs uppercase tracking-wider">
								{title}
							</p>
							<h2 className="mt-2 font-semibold text-2xl tracking-tight">
								Cast &amp; crew
							</h2>
						</div>
						<ViewAllSection
							label="Cast"
							cards={cast}
							row="cast"
							onSelect={setPersonSeed}
						/>
						<ViewAllSection
							label="Crew"
							cards={crew}
							row="crew"
							onSelect={setPersonSeed}
						/>
					</div>
				</DetailDrawerScrollBody>
				<SheetScrollScrims
					showHeaderFade={showHeaderFade}
					showFooterFade={showFooterFade}
					footerTone="filmography"
				/>
			</div>

			<DetailVaulNestedSheet
				open={personSeed != null}
				onOpenChange={(next) => {
					if (!next) setPersonSeed(null);
				}}
				title={personSeed ? `${personSeed.name} — filmography` : "Filmography"}
				description={
					personSeed
						? `Films and TV shows featuring ${personSeed.name}.`
						: undefined
				}
				handleLeading={
					personSeed ? (
						<PersonFilmographyDrawerLeading
							name={personSeed.name}
							profilePath={personSeed.profilePath}
							visible={!personNameVisible}
						/>
					) : null
				}
				handleTrailing={
					personSeed ? (
						<PersonFilmographyDrawerTrailing
							personId={personSeed.personId}
							personName={personSeed.name}
						/>
					) : null
				}
			>
				{personSeed ? (
					<PersonFilmographyPanel
						seed={personSeed}
						active={personSeed != null}
						nested
						onNameVisibleChange={setPersonNameVisible}
					/>
				) : null}
			</DetailVaulNestedSheet>
		</DetailVaulSheet>
	);
}

const ARC_MIN_PORTRAITS = 3;

/** The arc shows faces; people without a picture stay in "View all". */
function arcCards(cards: ArcCard[]): ArcCard[] {
	const pictured = cards.filter((card) => card.imageUrl);
	return pictured.length >= ARC_MIN_PORTRAITS ? pictured : cards;
}

/** Cast & Crew (film section shell): character cards on the movie arc, actor face as a corner badge; crew arc below. */
export function GameCastArc({
	credits,
	title,
}: {
	credits: GameCredits;
	title: string;
}) {
	const cast = useMemo(() => credits.cast.map(castCard), [credits.cast]);
	const crew = useMemo(() => credits.crew.map(crewCard), [credits.crew]);
	if (!cast.length && !crew.length) return null;
	return (
		<MovieDetailBodySection id={GAME_DETAIL_SECTION.cast} title="Cast & Crew">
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
				{cast.length ? <ArcRow cards={arcCards(cast)} row="cast" /> : null}
				{/* Same spot as the film arc: pulled into the gap, above the portrait scrims. */}
				<div className="pointer-events-none relative z-20 -my-1 flex shrink-0 items-center justify-center sm:-my-4">
					<div className="pointer-events-auto">
						<GameCastCrewViewAllDrawer title={title} cast={cast} crew={crew} />
					</div>
				</div>
				{crew.length ? <ArcRow cards={arcCards(crew)} row="crew" /> : null}
			</div>
		</MovieDetailBodySection>
	);
}
