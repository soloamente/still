"use client";

import { Loader4Glyph18 } from "@still/ui/icons/nucleo-ui/Loader4Glyph18";
import { MediaPauseGlyph18 } from "@still/ui/icons/nucleo-ui/MediaPauseGlyph18";
import { MediaPlayGlyph18 } from "@still/ui/icons/nucleo-ui/MediaPlayGlyph18";
import { cn } from "@still/ui/lib/utils";

import { togglePreview, usePreviewPlayer } from "@/lib/music/preview-player";
import { toast } from "@/lib/toast";

type PreviewView = "idle" | "loading" | "playing" | "paused";

/** Where the shared player stands for one album or one song. */
export function usePreviewView(
	id: string,
	kind: "album" | "song",
): PreviewView {
	return usePreviewPlayer((state) => {
		if (state.pendingId === id) return "loading";
		const track = state.queue[state.index];
		const isMine = (kind === "album" ? track?.albumId : track?.songId) === id;
		return isMine ? state.status : "idle";
	});
}

/** Starts a preview and says so when there is none. */
export function startPreview(play: () => Promise<boolean>): void {
	play()
		.then((hasClip) => {
			if (!hasClip) toast.message("No preview for this one");
		})
		.catch(() => toast.failed("Couldn't play this", () => startPreview(play)));
}

export function PreviewIcon({ view }: { view: PreviewView }) {
	if (view === "loading") {
		return <Loader4Glyph18 aria-hidden className="size-4 animate-spin" />;
	}
	return view === "playing" ? (
		<MediaPauseGlyph18 aria-hidden className="size-4" />
	) : (
		<MediaPlayGlyph18 aria-hidden className="size-4" />
	);
}

export function PreviewButton({
	id,
	kind,
	title,
	play,
	className,
}: {
	id: string;
	kind: "album" | "song";
	title: string;
	play: () => Promise<boolean>;
	className?: string;
}) {
	const view = usePreviewView(id, kind);
	const isLoaded = view === "playing" || view === "paused";
	return (
		<button
			type="button"
			aria-label={view === "playing" ? `Pause ${title}` : `Play ${title}`}
			aria-busy={view === "loading" || undefined}
			onClick={() => (isLoaded ? togglePreview() : startPreview(play))}
			className={cn(
				"flex size-10 cursor-pointer items-center justify-center rounded-full outline-none transition-transform duration-150 ease-out focus-visible:ring-2 focus-visible:ring-foreground active:scale-[0.96] motion-reduce:transition-none",
				className,
			)}
		>
			<PreviewIcon view={view} />
		</button>
	);
}
