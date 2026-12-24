"use client";

import { AlbumSleeve } from "@/components/music/album-sleeve";
import {
	PreviewIcon,
	startPreview,
	usePreviewView,
} from "@/components/music/preview-button";
import { togglePreview } from "@/lib/music/preview-player";

/** The big sleeve. Press it: the record slides out and turns while a preview plays. */
export function HeroSleeve({
	id,
	kind,
	title,
	coverUrl,
	play,
}: {
	id: string;
	kind: "album" | "song";
	title: string;
	coverUrl: string | null;
	play: () => Promise<boolean>;
}) {
	const view = usePreviewView(id, kind);
	const isLoaded = view === "playing" || view === "paused";
	return (
		<button
			type="button"
			aria-label={view === "playing" ? `Pause ${title}` : `Play ${title}`}
			aria-busy={view === "loading" || undefined}
			onClick={() => (isLoaded ? togglePreview() : startPreview(play))}
			className="group relative mb-8 block w-56 cursor-pointer rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-4 focus-visible:ring-offset-card sm:w-72"
		>
			<AlbumSleeve
				coverUrl={coverUrl}
				record="hover"
				isPlaying={isLoaded}
				isSpinning={view === "playing"}
				priority
				className="music-hero-sleeve"
			/>
			{view === "idle" || view === "loading" ? (
				<span className="absolute bottom-3 left-3 flex size-11 items-center justify-center rounded-full bg-black/70 text-white">
					<PreviewIcon view={view} />
				</span>
			) : null}
		</button>
	);
}
