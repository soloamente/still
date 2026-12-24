import IconAppleMusic from "@still/ui/icons/apple-music";
import IconCider from "@still/ui/icons/cider";
import IconClockRotateClockwise from "@still/ui/icons/clock-rotate-clockwise";
import { MusicGlyph18 } from "@still/ui/icons/nucleo-ui/MusicGlyph18";
import IconSpotifyBrand from "@still/ui/icons/spotify-brand";
import { cn } from "@still/ui/lib/utils";

import type { MusicProvider } from "@/lib/music/music-types";

/** The service's own mark; a note for the ones without artwork in the kit. */
export function ProviderMark({
	provider,
	className,
}: {
	provider: MusicProvider;
	className?: string;
}) {
	if (provider === "spotify") {
		return (
			<IconSpotifyBrand
				size={18}
				className={cn("shrink-0 text-[#1ED760]", className)}
			/>
		);
	}
	if (provider === "apple") {
		return <IconAppleMusic size={18} className={cn("shrink-0", className)} />;
	}
	if (provider === "cider") {
		return <IconCider size={18} className={cn("shrink-0", className)} />;
	}
	return (
		<MusicGlyph18
			aria-hidden
			className={cn("size-[18px] shrink-0", className)}
		/>
	);
}

export function ListenLaterMark() {
	return (
		<span className="mt-0.5 shrink-0 text-muted-foreground">
			<IconClockRotateClockwise size="16px" aria-hidden />
			<span className="sr-only">On your Listen later</span>
		</span>
	);
}
