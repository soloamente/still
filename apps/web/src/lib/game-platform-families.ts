import type { GameRelease } from "@/lib/game-extras-client";

export type GamePlatformVersion = { name: string; date: string | null };

export type GamePlatformFamily = {
	id: string;
	label: string;
	versions: GamePlatformVersion[];
};

const FAMILIES: readonly { id: string; label: string; test: RegExp }[] = [
	{ id: "playstation", label: "PlayStation", test: /playstation|^ps ?vita/i },
	{ id: "xbox", label: "Xbox", test: /xbox/i },
	{
		id: "nintendo",
		label: "Nintendo",
		test: /nintendo|\bwii\b|switch|game ?boy|gamecube|famicom|virtual boy/i,
	},
	{
		id: "computer",
		label: "Computer",
		test: /windows|^pc\b|^mac\b|macos|os x|linux|steamos|^dos$|amiga|commodore|zx spectrum/i,
	},
	{ id: "mobile", label: "Mobile", test: /^ios$|android|windows phone/i },
];

/** IGDB spells some platforms out; the row shows the everyday name. */
const VERSION_NAMES: Record<string, string> = {
	"PC (Microsoft Windows)": "Windows",
	Mac: "macOS",
};

/**
 * Platforms by maker, each with the date it came out there. Newest release
 * first inside a maker, so the version people buy today leads.
 */
export function gamePlatformFamilies(
	platformNames: readonly string[],
	releases: readonly GameRelease[],
): GamePlatformFamily[] {
	const dateByPlatform = new Map(
		releases.map((release) => [release.platform, release.date]),
	);
	const byFamily = new Map<string, GamePlatformFamily>();
	for (const raw of new Set(platformNames.map((name) => name.trim()))) {
		if (!raw) continue;
		const known = FAMILIES.find((family) => family.test.test(raw));
		const id = known?.id ?? "other";
		const family = byFamily.get(id) ?? {
			id,
			label: known?.label ?? "Other",
			versions: [],
		};
		const version = {
			name: VERSION_NAMES[raw] ?? raw,
			date: dateByPlatform.get(raw) ?? null,
		};
		byFamily.set(id, { ...family, versions: [...family.versions, version] });
	}
	const order = [...FAMILIES.map((family) => family.id), "other"];
	return [...byFamily.values()]
		.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
		.map((family) => ({
			...family,
			versions: [...family.versions].sort((a, b) =>
				(b.date ?? "").localeCompare(a.date ?? ""),
			),
		}));
}
