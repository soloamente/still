export type GamePlatformGroup =
	| "pc"
	| "playstation"
	| "xbox"
	| "nintendo"
	| "other";
export type GamePlatformPill =
	| "all"
	| "pc"
	| "playstation"
	| "xbox"
	| "nintendo";

const PC_PLATFORM_IDS = new Set([3, 6, 14]);

export function groupForPlatform(input: {
	id: number;
	family: string | null;
}): GamePlatformGroup {
	if (PC_PLATFORM_IDS.has(input.id)) return "pc";
	if (input.family === "PlayStation") return "playstation";
	if (input.family === "Xbox") return "xbox";
	if (input.family === "Nintendo") return "nintendo";
	return "other";
}

export function matchesPlatformPill(
	groups: readonly GamePlatformGroup[],
	pill: GamePlatformPill,
): boolean {
	if (pill === "all") return true;
	return groups.includes(pill);
}
