/**
 * Hand-curated watch orders that no open data source carries (in-story
 * chronology, creator-intended order). Spec:
 * `docs/superpowers/specs/2026-12-02-franchise-watch-order-design.md`.
 *
 * Entries are `movie:{tmdbId}` / `tv:{tmdbId}` keys; a franchise's members are
 * the union of its order lists. Release order is always derived from dates, so
 * it is never listed here.
 */

export type CuratedOrderKind = "chronological" | "intended";

export type CuratedFranchise = {
	id: string;
	name: string;
	orders: Partial<
		Record<CuratedOrderKind, { note?: string; entries: readonly string[] }>
	>;
};

export const CURATED_FRANCHISES: readonly CuratedFranchise[] = [
	{
		id: "star-wars",
		name: "Star Wars",
		orders: {
			chronological: {
				note: "In-universe timeline.",
				entries: [
					"movie:1893",
					"movie:1894",
					"tv:4194",
					"movie:1895",
					"movie:348350",
					"tv:92830",
					"tv:83867",
					"tv:60554",
					"movie:330459",
					"movie:11",
					"movie:1891",
					"movie:1892",
					"tv:82856",
					"tv:115036",
					"tv:114461",
					"movie:140607",
					"movie:181808",
					"movie:181812",
				],
			},
			intended: {
				note: "George Lucas's episode numbering, Episodes I to IX.",
				entries: [
					"movie:1893",
					"movie:1894",
					"movie:1895",
					"movie:11",
					"movie:1891",
					"movie:1892",
					"movie:140607",
					"movie:181808",
					"movie:181812",
				],
			},
		},
	},
	{
		id: "mcu-infinity-saga",
		name: "Marvel's Infinity Saga",
		orders: {
			chronological: {
				note: "Marvel Studios' official timeline order.",
				entries: [
					"movie:1771",
					"movie:299537",
					"movie:1726",
					"movie:10138",
					"movie:1724",
					"movie:10195",
					"movie:24428",
					"movie:76338",
					"movie:68721",
					"movie:100402",
					"movie:118340",
					"movie:283995",
					"movie:99861",
					"movie:102899",
					"movie:271110",
					"movie:497698",
					"movie:284054",
					"movie:315635",
					"movie:284052",
					"movie:284053",
					"movie:363088",
					"movie:299536",
					"movie:299534",
					"movie:429617",
				],
			},
		},
	},
	{
		id: "wizarding-world",
		name: "Wizarding World",
		orders: {
			chronological: {
				note: "Fantastic Beasts is set decades before Harry Potter.",
				entries: [
					"movie:259316",
					"movie:338952",
					"movie:338953",
					"movie:671",
					"movie:672",
					"movie:673",
					"movie:674",
					"movie:675",
					"movie:767",
					"movie:12444",
					"movie:12445",
				],
			},
		},
	},
	{
		id: "middle-earth",
		name: "Middle-earth",
		orders: {
			chronological: {
				note: "The Hobbit is set 60 years before The Lord of the Rings.",
				entries: [
					"movie:49051",
					"movie:57158",
					"movie:122917",
					"movie:120",
					"movie:121",
					"movie:122",
				],
			},
		},
	},
	{
		id: "breaking-bad",
		name: "Breaking Bad universe",
		orders: {
			chronological: {
				note: "Better Call Saul starts before Breaking Bad; its final episodes follow El Camino.",
				entries: ["tv:60059", "tv:1396", "movie:559969"],
			},
		},
	},
];

/** Curated franchises whose orders contain `key`. */
export function curatedFranchisesFor(key: string): CuratedFranchise[] {
	return CURATED_FRANCHISES.filter((f) =>
		Object.values(f.orders).some((o) => o?.entries.includes(key)),
	);
}
