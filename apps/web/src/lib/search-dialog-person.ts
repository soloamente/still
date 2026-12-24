import type { CastCrewSearchHit } from "@/lib/cast-crew-search-query";
import { personRole } from "@/lib/og/og-person-role";

/** What a card draws. Music artists have a line of their own instead of a role. */
export type PersonCard = Omit<CastCrewSearchHit, "id"> & {
	line?: string | null;
};

/** Who they are: "Director", or "Electropop · Japan" for a music artist. */
export const personLine = (person: PersonCard): string | null =>
	person.line ?? personRole(person.knownForDepartment);

/** People with a photo first, so the wall has no blank faces among the portraits. */
export function photosFirst(
	people: readonly CastCrewSearchHit[],
): CastCrewSearchHit[] {
	return [
		...people.filter((person) => person.profileUrl),
		...people.filter((person) => !person.profileUrl),
	];
}

/** What a screen reader hears for a person, e.g. "Wes Anderson, Director, known for …". */
export function personSpokenLabel(person: PersonCard): string {
	return [
		person.name,
		personLine(person),
		person.knownForTitles.length > 0
			? `known for ${person.knownForTitles.join(", ")}`
			: null,
		person.isFavorited ? "favorited" : null,
	]
		.filter(Boolean)
		.join(", ");
}

/** Both TMDb portrait sizes, so a small tile loads the small file. */
export function portraitSrcSet(url: string): string | undefined {
	if (!url.includes("/w185/")) return undefined;
	return `${url} 185w, ${url.replace("/w185/", "/h632/")} 421w`;
}

/** Bottom fade in the portrait's own color, dark enough for white text on any photo. */
export function personScrimStyle(rgb: string | null): {
	backgroundImage: string;
} {
	const ink = rgb
		? `color-mix(in oklab, ${rgb} 45%, black)`
		: "rgb(14, 14, 15)";
	const at = (percent: number) =>
		`color-mix(in oklab, ${ink} ${percent}%, transparent)`;
	return {
		backgroundImage: `linear-gradient(to top, ${ink} 0%, ${at(84)} 18%, ${at(48)} 38%, ${at(14)} 56%, transparent 70%)`,
	};
}
