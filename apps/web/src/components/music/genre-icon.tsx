import { DigitalPianoGlyph24 } from "@still/ui/icons/nucleo-core/DigitalPianoGlyph24";
import { DrumsGlyph24 } from "@still/ui/icons/nucleo-core/DrumsGlyph24";
import { GuitarGlyph24 } from "@still/ui/icons/nucleo-core/GuitarGlyph24";
import { MicrophoneGlyph24 } from "@still/ui/icons/nucleo-core/MicrophoneGlyph24";
import { Piano2Glyph24 } from "@still/ui/icons/nucleo-core/Piano2Glyph24";
import { RecordPlayerGlyph24 } from "@still/ui/icons/nucleo-core/RecordPlayerGlyph24";
import { SaxophoneGlyph24 } from "@still/ui/icons/nucleo-core/SaxophoneGlyph24";
import { TrumpetGlyph24 } from "@still/ui/icons/nucleo-core/TrumpetGlyph24";
import { ViolinGlyph24 } from "@still/ui/icons/nucleo-core/ViolinGlyph24";
import { MusicGlyph18 } from "@still/ui/icons/nucleo-ui/MusicGlyph18";
import { RockOnGlyph18 } from "@still/ui/icons/nucleo-ui/RockOnGlyph18";
import type { ComponentType } from "react";

import type { MusicGenre } from "@/lib/music/music-genres";

const ICONS: Record<MusicGenre, ComponentType<{ className?: string }>> = {
	all: MusicGlyph18,
	rock: DrumsGlyph24,
	pop: MicrophoneGlyph24,
	hiphop: RecordPlayerGlyph24,
	electronic: DigitalPianoGlyph24,
	rnb: Piano2Glyph24,
	metal: RockOnGlyph18,
	jazz: SaxophoneGlyph24,
	folk: GuitarGlyph24,
	classical: ViolinGlyph24,
	latin: TrumpetGlyph24,
};

/** Decorative: the genre's name always stands beside it. */
export function GenreIcon({ genre }: { genre: MusicGenre }) {
	const Icon = ICONS[genre];
	return (
		<span aria-hidden className="inline-flex shrink-0">
			<Icon className="size-[18px]" />
		</span>
	);
}
