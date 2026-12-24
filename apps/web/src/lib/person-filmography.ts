/** One film or series credit row from `GET /api/people/:id`. */
export type PersonFilmographyRow = {
	tmdbId: number;
	mediaKind: "movie" | "tv";
	title: string;
	posterUrl: string | null;
	releaseDate: string | null;
	roles: string[];
	/** Patron diary score on poster scrim (profile filmography lobby). */
	posterCaption?: string | null;
};

export type PersonFilmographyPayload = {
	code?: "TMDB_UNCONFIGURED";
	hint?: string;
	person: {
		id: number;
		name: string;
		knownForDepartment?: string;
		profilePath: string | null;
		profileUrl: string | null;
		biography?: string | null;
		birthday?: string | null;
		deathday?: string | null;
		placeOfBirth?: string | null;
	} | null;
	/** Tagged film/TV frames + extra headshots (person page About rail). */
	screenshots?: {
		key: string;
		src: string;
		label?: string;
		aspectRatio?: number;
	}[];
	filmography: PersonFilmographyRow[];
};

/**
 * Biography split for the drawer: the first sentence (two when the first is
 * very short) as the bold lead, the rest as body text.
 */
export function splitPersonBiography(raw: string | null | undefined): {
	lead: string | null;
	body: string | null;
} {
	const text = raw?.replace(/\s+/g, " ").trim();
	if (!text) return { lead: null, body: null };
	const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/);
	let leadCount = 1;
	if ((sentences[0]?.length ?? 0) < 60 && sentences.length > 1) leadCount = 2;
	const lead = sentences.slice(0, leadCount).join(" ").trim();
	const body = sentences.slice(leadCount).join(" ").trim();
	return { lead: lead || null, body: body || null };
}

/** Seed shown instantly while TMDb filmography loads in a drawer. */
export type PersonFilmographySeed = {
	personId: number;
	name: string;
	profilePath: string | null;
	/** Role on the title the user tapped from (character or crew job). */
	roleHint?: string;
	/** Whether `roleHint` is a character (cast) or a job (crew). */
	roleKind?: "cast" | "crew";
};

/**
 * Filmography rows use `releaseDate` for sorting and display; treat strings and
 * revived `Date` instances the same so `.slice` never runs on non-strings.
 */
export function filmographyReleaseYear(raw: unknown): string | null {
	if (raw == null) return null;
	if (typeof raw === "string") {
		const s = raw.trim();
		return s.length >= 4 ? s.slice(0, 4) : s || null;
	}
	if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
		return String(raw.getFullYear());
	}
	return null;
}

/**
 * Returns a new array sorted by release year descending (newest first).
 * Entries with no parseable year sort last; equal years keep input order.
 */
export function sortFilmographyByYearDesc<
	T extends { releaseDate: string | null },
>(items: T[]): T[] {
	return items
		.map((item, index) => ({ item, index }))
		.sort((a, b) => {
			const ya = Number(
				filmographyReleaseYear(a.item.releaseDate) ?? Number.NEGATIVE_INFINITY,
			);
			const yb = Number(
				filmographyReleaseYear(b.item.releaseDate) ?? Number.NEGATIVE_INFINITY,
			);
			if (yb !== ya) return yb - ya;
			return a.index - b.index;
		})
		.map(({ item }) => item);
}

/** Client-side filter for the person filmography catalogue (title, role, year, medium). */
export function filterPersonFilmographyRows(
	rows: PersonFilmographyRow[],
	query: string,
): PersonFilmographyRow[] {
	const normalized = query.trim().toLowerCase();
	if (!normalized) return rows;

	return rows.filter((row) => {
		const year = filmographyReleaseYear(row.releaseDate);
		const haystack = [
			row.title,
			row.roles.join(" "),
			year,
			row.mediaKind === "tv" ? "tv show series" : "film movie",
		]
			.join(" ")
			.toLowerCase();

		return haystack.includes(normalized);
	});
}
