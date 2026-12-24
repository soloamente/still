"use client";

import { ArrowUpRightGlyph18 } from "@still/ui/icons/nucleo-ui/ArrowUpRightGlyph18";
import { OfficeGlyph18 } from "@still/ui/icons/nucleo-ui/OfficeGlyph18";
import { type ReactNode, useState } from "react";
import type { GameDetailPayload } from "@/app/(app)/games/games-detail-view";
import { GameFactBadge } from "@/components/games/game-fact-badge";
import { GameFactIcon } from "@/components/games/game-fact-icon";
import { SearchDialogStudioLogo } from "@/components/home/search-dialog-studio-logo";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { GAME_DETAIL_SECTION } from "@/lib/game-detail-sections";
import type {
	GameCompany,
	GameFacts,
	GameLanguage,
	GameLinkKind,
} from "@/lib/game-extras-client";
import {
	openGameCompanySearch,
	openGameFacetSearch,
} from "@/lib/open-game-search";
import type { GameFacetKind } from "@/lib/search-query-tags";

const LINK_LABEL: Record<GameLinkKind, string> = {
	official: "Official site",
	wiki: "Community wiki",
	wikipedia: "Wikipedia",
	reddit: "Reddit",
	discord: "Discord",
	youtube: "YouTube",
	twitch: "Twitch",
};

const FOCUS_CLASS =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card";

function languageNames(list: readonly GameLanguage[]): string {
	return list.map((language) => language.name).join(", ");
}

/** Voices are the part people look for, so they lead; text-only follows. */
function LanguagesFact({ languages }: { languages: readonly GameLanguage[] }) {
	const [open, setOpen] = useState(false);
	const voiced = languages.filter((language) => language.audio);
	const written = languages.filter((language) => !language.audio);
	return (
		<div className="flex flex-col items-start gap-1.5">
			<span className="tabular-nums">
				{voiced.length ? `${voiced.length} with voices, ` : ""}
				{languages.length} in total
			</span>
			{open ? (
				<dl className="flex flex-col gap-2 text-muted-foreground">
					{voiced.length ? (
						<div>
							<dt className="inline text-foreground">Voices and text: </dt>
							<dd className="inline">{languageNames(voiced)}</dd>
						</div>
					) : null}
					{written.length ? (
						<div>
							<dt className="inline text-foreground">Text only: </dt>
							<dd className="inline">{languageNames(written)}</dd>
						</div>
					) : null}
				</dl>
			) : null}
			<button
				type="button"
				aria-expanded={open}
				onClick={() => setOpen((prev) => !prev)}
				className={`rounded-full font-medium text-muted-foreground text-sm [@media(hover:hover)]:hover:text-foreground ${FOCUS_CLASS}`}
			>
				{open ? "Hide languages" : "Show languages"}
			</button>
		</div>
	);
}

/** The company's own logo, or a building when it has none. */
function CompanyLogo({ company }: { company: GameCompany | null }) {
	if (!company?.logoUrl) {
		return (
			<OfficeGlyph18
				className="size-4 shrink-0 text-muted-foreground"
				aria-hidden
			/>
		);
	}
	return (
		<SearchDialogStudioLogo
			studioId={company.id}
			studioName={company.name}
			fallbackLogoUrl={company.logoUrl}
			variant="pillDialog"
			isGameStudio
			className="-ml-1.5 bg-background"
		/>
	);
}

type Badge = { label: string; icon: ReactNode; onSearch?: () => void };

function facetBadges(
	facet: GameFacetKind,
	names: readonly string[] | undefined,
): Badge[] {
	return (names ?? []).map((name) => ({
		label: name,
		icon: (
			<GameFactIcon
				facet={facet}
				name={name}
				className="size-4 shrink-0 text-muted-foreground"
			/>
		),
		onSearch: () => openGameFacetSearch(facet, name),
	}));
}

/** Credited companies; until they load, the stored name without a search. */
function companyBadges(
	companies: readonly GameCompany[],
	fallback: string | null,
): Badge[] {
	if (companies.length === 0) {
		return fallback
			? [{ label: fallback, icon: <CompanyLogo company={null} /> }]
			: [];
	}
	return companies.map((company) => ({
		label: company.name,
		icon: <CompanyLogo company={company} />,
		onSearch: () => openGameCompanySearch(company),
	}));
}

/** Reference facts: who made it, what it is, how it's rated, where to read more. */
export function GameFactsSection({
	about,
	facts,
}: {
	about: GameDetailPayload["about"];
	/** Null until the extras load, or when they fail. */
	facts: GameFacts | null;
}) {
	const companies = facts?.companies ?? [];
	const rows: { label: string; badges: Badge[] }[] = [
		{
			label: "Developer",
			badges: companyBadges(
				companies.filter((company) => company.developer),
				about.developer,
			),
		},
		{
			label: "Publisher",
			badges: companyBadges(
				companies.filter((company) => company.publisher),
				about.publisher,
			),
		},
		{ label: "Genres", badges: facetBadges("genre", about.genres) },
		{ label: "Themes", badges: facetBadges("theme", facts?.themes) },
		{ label: "Engine", badges: facetBadges("engine", facts?.engines) },
		{
			label: "Age rating",
			badges: facetBadges(
				"age",
				facts?.ageRatings.map((rating) => `${rating.board} ${rating.label}`),
			),
		},
	].filter((row) => row.badges.length > 0);
	const languages = facts?.languages ?? [];
	const links = facts?.links ?? [];
	if (!rows.length && !languages.length && !links.length) return null;

	return (
		<MovieDetailBodySection id={GAME_DETAIL_SECTION.details} title="Details">
			<div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
				<dl className="grid gap-x-10 gap-y-5 rounded-3xl bg-background p-5 sm:grid-cols-2 sm:p-7">
					{rows.map((row) => (
						<div key={row.label} className="min-w-0">
							<dt className="text-muted-foreground text-sm">{row.label}</dt>
							<dd className="mt-2 flex flex-wrap gap-2">
								{row.badges.map((badge) => (
									<GameFactBadge key={badge.label} {...badge} />
								))}
							</dd>
						</div>
					))}
					{languages.length ? (
						<div className="min-w-0">
							<dt className="text-muted-foreground text-sm">Languages</dt>
							<dd className="mt-2 text-foreground text-sm leading-relaxed">
								<LanguagesFact languages={languages} />
							</dd>
						</div>
					) : null}
				</dl>
				{links.length ? (
					<ul className="flex flex-wrap justify-center gap-2">
						{links.map((link) => (
							<li key={link.kind}>
								<a
									href={link.url}
									target="_blank"
									rel="noopener noreferrer"
									className={`inline-flex h-10 items-center gap-1.5 rounded-full bg-background px-4 font-medium text-foreground text-sm transition-opacity [@media(hover:hover)]:hover:opacity-80 ${FOCUS_CLASS}`}
								>
									{LINK_LABEL[link.kind]}
									<ArrowUpRightGlyph18
										className="size-3 text-muted-foreground"
										aria-hidden
									/>
								</a>
							</li>
						))}
					</ul>
				) : null}
			</div>
		</MovieDetailBodySection>
	);
}
