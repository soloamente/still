import { LibraryMark } from "@/components/music/library-mark";
import { ProviderMark } from "@/components/music/music-marks";
import type { MusicProvider } from "@/lib/music/music-types";

/**
 * The library is one, whatever service brought it in. Spotify asks for its own
 * mark and a link beside everything it sends, so only its music keeps one.
 */
export function SyncedMark({
	provider,
	title,
	url,
	isFavorite = false,
}: {
	provider: MusicProvider;
	title: string;
	url?: string | null;
	isFavorite?: boolean;
}) {
	return (
		<span className="inline-flex shrink-0 items-center gap-2">
			<LibraryMark isFavorite={isFavorite} />
			{provider === "spotify" && url ? (
				<a
					href={url}
					target="_blank"
					rel="noreferrer"
					aria-label={`Open ${title} on Spotify`}
					className="rounded-full p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-foreground"
				>
					<ProviderMark provider="spotify" />
				</a>
			) : provider === "spotify" ? (
				<ProviderMark provider="spotify" />
			) : null}
		</span>
	);
}
