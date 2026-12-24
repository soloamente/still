import Link from "next/link";

import { CoverImage } from "@/components/music/album-sleeve";
import { SectionTitle } from "@/components/music/music-detail-sections";
import type { AlbumCard } from "@/lib/music/music-types";

const DATE = new Intl.DateTimeFormat("en-US", {
	dateStyle: "long",
	timeZone: "UTC",
});

/** MusicBrainz sometimes knows only the year or the month. */
function releasedOn(date: string | null): string | null {
	if (!date) return null;
	return date.length === 10
		? DATE.format(new Date(`${date}T00:00:00Z`))
		: date.slice(0, 4);
}

const CARD_CLASS =
	"flex w-full max-w-xl items-center gap-4 rounded-3xl bg-background p-3 pr-5 outline-none transition-[scale] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-foreground active:scale-[0.99] motion-reduce:transition-none";

/** Their newest release that is out. Null while it loads. */
export function ArtistLatest({ release }: { release: AlbumCard | null }) {
	const line = [release?.type, releasedOn(release?.releaseDate ?? null)]
		.filter(Boolean)
		.join(" · ");
	const body = release ? (
		<>
			<span className="block size-24 shrink-0 overflow-hidden rounded-2xl sm:size-28">
				<CoverImage coverUrl={release.coverUrl} size={500} priority />
			</span>
			<span className="min-w-0 flex-1">
				<span className="line-clamp-2 block font-semibold text-foreground text-lg leading-snug">
					{release.title}
				</span>
				<span className="mt-1 block text-muted-foreground text-sm">{line}</span>
			</span>
		</>
	) : null;
	return (
		<section aria-label="Latest release" aria-busy={!release} className="px-4">
			<SectionTitle className="mb-3">Latest release</SectionTitle>
			{!release ? (
				<div
					aria-hidden
					className="h-30 max-w-xl animate-pulse rounded-3xl bg-background/50 motion-reduce:animate-none sm:h-34"
				/>
			) : (
				<Link href={`/music/albums/${release.id}`} className={CARD_CLASS}>
					{body}
				</Link>
			)}
		</section>
	);
}
