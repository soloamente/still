/**
 * Generated share cards for films, series, games and people: the editable settings
 * (`apps/web/og-catalogue.json`, edited in the Link Previews tool's Catalogue view),
 * and the pure mapping from API payloads to card data. No server or DOM APIs, so the
 * card routes, the tool and its save endpoint all share it.
 */

import { personRole } from "@/lib/og/og-person-role";
import catalogueJson from "../../../og-catalogue.json";
import imagesJson from "../../../og-images.json";

export type OgCatalogueKind = "movie" | "tv" | "game" | "person";

export const OG_CATALOGUE_KINDS: readonly OgCatalogueKind[] = [
	"movie",
	"tv",
	"game",
	"person",
];

export type OgCatalogueTheme = "light" | "dark";

export interface OgCatalogueConfig {
	theme: OgCatalogueTheme;
	/** Append the year (titles) or role (people) after the label. */
	showDetail: boolean;
	labels: Record<OgCatalogueKind, string>;
}

export const OG_CATALOGUE_CONFIG = catalogueJson as OgCatalogueConfig;

export interface OgCardColors {
	background: string;
	ink: string;
	label: string;
	panel: string;
}

type ImagesColors = {
	system: {
		colors: Record<
			OgCatalogueTheme,
			{ background: string; ink: string; label: string }
		> & { panel: string };
	};
};

/** Same palette as the saved share images (`og-images.json`). */
export function catalogueColors(theme: OgCatalogueTheme): OgCardColors {
	const { colors } = (imagesJson as ImagesColors).system;
	return { ...colors[theme], panel: colors.panel };
}

export interface OgCardData {
	kind: OgCatalogueKind;
	title: string;
	/** Year for titles, best-known role for people. */
	detail: string | null;
	imageUrl: string | null;
}

/** `Sense Cinema`, or `Sense Cinema · 2010` with `showDetail`. */
export function catalogueLabel(
	card: Pick<OgCardData, "kind" | "detail">,
	config: OgCatalogueConfig,
): string {
	const label = config.labels[card.kind];
	return config.showDetail && card.detail
		? `${label}  ·  ${card.detail}`
		: label;
}

/* ---------------------------------------------------------------- mappers */

const TMDB_POSTER_BASE = "https://image.tmdb.org/t/p/w780";

type ListingRow = {
	title?: string | null;
	year?: number | null;
	posterPath?: string | null;
	poster_url?: string | null;
};

function posterUrl(row: ListingRow): string | null {
	if (row.posterPath) return `${TMDB_POSTER_BASE}${row.posterPath}`;
	return row.poster_url ?? null;
}

function listingCard(
	kind: "movie" | "tv",
	row: ListingRow | null | undefined,
): OgCardData | null {
	if (!row?.title) return null;
	return {
		kind,
		title: row.title,
		detail: row.year ? String(row.year) : null,
		imageUrl: posterUrl(row),
	};
}

export function cardFromMovie(row: unknown): OgCardData | null {
	return listingCard("movie", row as ListingRow | null);
}

export function cardFromTv(row: unknown): OgCardData | null {
	return listingCard("tv", row as ListingRow | null);
}

type GameRow = {
	title?: string | null;
	year?: number | null;
	coverUrl?: string | null;
};

export function cardFromGame(raw: unknown): OgCardData | null {
	const row = raw as GameRow | null;
	if (!row?.title) return null;
	return {
		kind: "game",
		title: row.title,
		detail: row.year ? String(row.year) : null,
		imageUrl: row.coverUrl ?? null,
	};
}

type PersonPayload = {
	person?: {
		name?: string | null;
		knownForDepartment?: string | null;
		profileUrl?: string | null;
	} | null;
};

export function cardFromPerson(raw: unknown): OgCardData | null {
	const person = (raw as PersonPayload | null)?.person;
	if (!person?.name) return null;
	return {
		kind: "person",
		title: person.name,
		detail: personRole(person.knownForDepartment),
		imageUrl: person.profileUrl ?? null,
	};
}

/* ---------------------------------------------------------------- validation */

export const OG_CATALOGUE_LABEL_MAX = 40;

/** A valid config, or a sentence saying what is wrong. */
export function parseCatalogueConfig(raw: unknown): OgCatalogueConfig | string {
	if (typeof raw !== "object" || raw === null) return "Send the card settings.";
	const { theme, showDetail, labels } = raw as Record<string, unknown>;
	if (theme !== "light" && theme !== "dark") {
		return "Choose a theme: light or dark.";
	}
	if (typeof showDetail !== "boolean") return "Choose whether to show details.";
	if (typeof labels !== "object" || labels === null) return "Add the labels.";
	const out = {} as Record<OgCatalogueKind, string>;
	for (const kind of OG_CATALOGUE_KINDS) {
		const value = (labels as Record<string, unknown>)[kind];
		const text = typeof value === "string" ? value.trim() : "";
		if (text.length < 1 || text.length > OG_CATALOGUE_LABEL_MAX) {
			return `Each label must be 1 to ${OG_CATALOGUE_LABEL_MAX} characters.`;
		}
		out[kind] = text;
	}
	return { theme, showDetail, labels: out };
}
