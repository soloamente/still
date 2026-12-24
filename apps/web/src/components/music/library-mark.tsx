import IconHeartFilled from "@still/ui/icons/heart-filled";
import { MusicAlbumGlyph18 } from "@still/ui/icons/nucleo-ui/MusicAlbumGlyph18";
import { cn } from "@still/ui/lib/utils";

import { HoverHint } from "@/components/ui/hover-hint";

/**
 * Where a title stands with the viewer, in one spot: a red heart when it is a
 * favorite, which also means it is in the library, or the library icon.
 */
export function KeptIcon({
	isFavorite,
	isInLibrary,
	size,
	className,
}: {
	isFavorite: boolean;
	isInLibrary: boolean;
	size: number;
	className?: string;
}) {
	if (isInLibrary && !isFavorite) {
		return (
			<MusicAlbumGlyph18
				aria-hidden
				width={size}
				height={size}
				className={className}
			/>
		);
	}
	return (
		<IconHeartFilled
			size={`${size}px`}
			aria-hidden
			className={cn(className, isFavorite && "text-red-500")}
		/>
	);
}

/** Beside a song or an album that is only shown, not changed. */
export function LibraryMark({ isFavorite = false }: { isFavorite?: boolean }) {
	const label = isFavorite ? "Favorite" : "In your library";
	return (
		<HoverHint label={label}>
			<span className="pointer-events-auto inline-flex shrink-0 text-muted-foreground">
				<KeptIcon isFavorite={isFavorite} isInLibrary size={16} />
				<span className="sr-only">{label}</span>
			</span>
		</HoverHint>
	);
}

/** The same, in words. */
export function LibraryNote() {
	return (
		<p className="mt-3 inline-flex items-center gap-2 text-foreground/80 text-sm">
			<MusicAlbumGlyph18 aria-hidden className="size-4" />
			In your library
		</p>
	);
}
