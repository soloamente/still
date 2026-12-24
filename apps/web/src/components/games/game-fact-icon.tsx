import { BombGlyph18 } from "@still/ui/icons/nucleo-ui/BombGlyph18";
import { BookGlyph18 } from "@still/ui/icons/nucleo-ui/BookGlyph18";
import { CarGlyph18 } from "@still/ui/icons/nucleo-ui/CarGlyph18";
import { ChessKnightGlyph18 } from "@still/ui/icons/nucleo-ui/ChessKnightGlyph18";
import { CircleQuestionGlyph18 } from "@still/ui/icons/nucleo-ui/CircleQuestionGlyph18";
import { ClapperboardGlyph18 } from "@still/ui/icons/nucleo-ui/ClapperboardGlyph18";
import { CompassGlyph18 } from "@still/ui/icons/nucleo-ui/CompassGlyph18";
import { CrosshairsGlyph18 } from "@still/ui/icons/nucleo-ui/CrosshairsGlyph18";
import { CubeGlyph18 } from "@still/ui/icons/nucleo-ui/CubeGlyph18";
import { DiceGlyph18 } from "@still/ui/icons/nucleo-ui/DiceGlyph18";
import { EarthGlyph18 } from "@still/ui/icons/nucleo-ui/EarthGlyph18";
import { EyeGlyph18 } from "@still/ui/icons/nucleo-ui/EyeGlyph18";
import { EyeSlashGlyph18 } from "@still/ui/icons/nucleo-ui/EyeSlashGlyph18";
import { FaceSmileGlyph18 } from "@still/ui/icons/nucleo-ui/FaceSmileGlyph18";
import { FileContentGlyph18 } from "@still/ui/icons/nucleo-ui/FileContentGlyph18";
import { GamepadGlyph18 } from "@still/ui/icons/nucleo-ui/GamepadGlyph18";
import { GearGlyph18 } from "@still/ui/icons/nucleo-ui/GearGlyph18";
import { GhostGlyph18 } from "@still/ui/icons/nucleo-ui/GhostGlyph18";
import { GiftGlyph18 } from "@still/ui/icons/nucleo-ui/GiftGlyph18";
import { GreekTempleGlyph18 } from "@still/ui/icons/nucleo-ui/GreekTempleGlyph18";
import { HandPointerGlyph18 } from "@still/ui/icons/nucleo-ui/HandPointerGlyph18";
import { HeartGlyph18 } from "@still/ui/icons/nucleo-ui/HeartGlyph18";
import { LightbulbGlyph18 } from "@still/ui/icons/nucleo-ui/LightbulbGlyph18";
import { MagicHatGlyph18 } from "@still/ui/icons/nucleo-ui/MagicHatGlyph18";
import { MusicGlyph18 } from "@still/ui/icons/nucleo-ui/MusicGlyph18";
import { OfficeGlyph18 } from "@still/ui/icons/nucleo-ui/OfficeGlyph18";
import { PlaneGlyph18 } from "@still/ui/icons/nucleo-ui/PlaneGlyph18";
import { PuzzlePieceGlyph18 } from "@still/ui/icons/nucleo-ui/PuzzlePieceGlyph18";
import { RocketGlyph18 } from "@still/ui/icons/nucleo-ui/RocketGlyph18";
import { ShieldCheckGlyph18 } from "@still/ui/icons/nucleo-ui/ShieldCheckGlyph18";
import { ShieldGlyph18 } from "@still/ui/icons/nucleo-ui/ShieldGlyph18";
import { SkullGlyph18 } from "@still/ui/icons/nucleo-ui/SkullGlyph18";
import { StairsGlyph18 } from "@still/ui/icons/nucleo-ui/StairsGlyph18";
import { SwordGlyph18 } from "@still/ui/icons/nucleo-ui/SwordGlyph18";
import { TagGlyph18 } from "@still/ui/icons/nucleo-ui/TagGlyph18";
import { TeepeeGlyph18 } from "@still/ui/icons/nucleo-ui/TeepeeGlyph18";
import { TrophyGlyph18 } from "@still/ui/icons/nucleo-ui/TrophyGlyph18";
import { TvGlyph18 } from "@still/ui/icons/nucleo-ui/TvGlyph18";
import { UserGlyph18 } from "@still/ui/icons/nucleo-ui/UserGlyph18";
import { UsersGlyph18 } from "@still/ui/icons/nucleo-ui/UsersGlyph18";
import type { ComponentType, SVGProps } from "react";

import type { GameFacetKind } from "@/lib/search-query-tags";

type Glyph = ComponentType<SVGProps<SVGSVGElement>>;

/** Every IGDB genre and theme, by its IGDB name in lower case. */
const GLYPH_BY_NAME: ReadonlyMap<string, Glyph> = new Map<string, Glyph>([
	// Genres
	["point-and-click", HandPointerGlyph18],
	["fighting", ShieldGlyph18],
	["shooter", CrosshairsGlyph18],
	["music", MusicGlyph18],
	["platform", StairsGlyph18],
	["puzzle", PuzzlePieceGlyph18],
	["racing", CarGlyph18],
	["real time strategy (rts)", ChessKnightGlyph18],
	["role-playing (rpg)", MagicHatGlyph18],
	["simulator", PlaneGlyph18],
	["sport", TrophyGlyph18],
	["strategy", ChessKnightGlyph18],
	["turn-based strategy (tbs)", ChessKnightGlyph18],
	["tactical", CrosshairsGlyph18],
	["hack and slash/beat 'em up", SwordGlyph18],
	["quiz/trivia", CircleQuestionGlyph18],
	["pinball", GamepadGlyph18],
	["adventure", CompassGlyph18],
	["indie", LightbulbGlyph18],
	["arcade", GamepadGlyph18],
	["visual novel", BookGlyph18],
	["card & board game", DiceGlyph18],
	["moba", UsersGlyph18],
	// Themes
	["action", SwordGlyph18],
	["fantasy", MagicHatGlyph18],
	["science fiction", RocketGlyph18],
	["horror", GhostGlyph18],
	["thriller", SkullGlyph18],
	["survival", TeepeeGlyph18],
	["historical", GreekTempleGlyph18],
	["stealth", EyeSlashGlyph18],
	["comedy", FaceSmileGlyph18],
	["business", OfficeGlyph18],
	["drama", ClapperboardGlyph18],
	["non-fiction", FileContentGlyph18],
	["sandbox", CubeGlyph18],
	["educational", BookGlyph18],
	["kids", FaceSmileGlyph18],
	["open world", EarthGlyph18],
	["warfare", BombGlyph18],
	["party", GiftGlyph18],
	["4x (explore, expand, exploit, and exterminate)", EarthGlyph18],
	["mystery", CircleQuestionGlyph18],
	["romance", HeartGlyph18],
]);

function modeGlyph(mode: string): Glyph {
	if (/single/i.test(mode)) return UserGlyph18;
	if (/massively|mmo/i.test(mode)) return EarthGlyph18;
	if (/split/i.test(mode)) return TvGlyph18;
	if (/co-?op|multi|battle/i.test(mode)) return UsersGlyph18;
	return GamepadGlyph18;
}

function glyphFor(facet: GameFacetKind, name: string): Glyph {
	if (facet === "mode") return modeGlyph(name);
	if (facet === "perspective") return EyeGlyph18;
	if (facet === "engine") return GearGlyph18;
	if (facet === "age") return ShieldCheckGlyph18;
	return GLYPH_BY_NAME.get(name.trim().toLowerCase()) ?? TagGlyph18;
}

/** The mark for a game genre, theme, engine, mode, view or age rating. */
export function GameFactIcon({
	facet,
	name,
	className,
}: {
	facet: GameFacetKind;
	name: string;
	className?: string;
}) {
	const Icon = glyphFor(facet, name);
	return <Icon className={className} aria-hidden />;
}
