"use client";

import { ArtistEvents } from "@/components/music/artist-events";
import { ArtistBanner, ArtistHero } from "@/components/music/artist-hero";
import { ArtistLatest } from "@/components/music/artist-latest";
import { ArtistLibrarySection } from "@/components/music/artist-library";
import { ArtistShelf } from "@/components/music/artist-shelf";
import { ArtistTopSongsSection } from "@/components/music/artist-top-songs";
import { ArtistVideos } from "@/components/music/artist-videos";
import { ArtistCredits } from "@/components/music/music-credits";
import { MusicDetailShell } from "@/components/music/music-detail-shell";
import { MusicDetailTopBar } from "@/components/music/music-detail-top-bar";
import { useMusicResource } from "@/lib/music/music-client";
import type {
	ArtistAbout,
	ArtistCatalogue,
	ArtistDetail,
} from "@/lib/music/music-types";
import { useListingDetailScrollReset } from "@/lib/use-listing-detail-scroll-reset";

export function ArtistView({
	artist,
	region,
}: {
	artist: ArtistDetail;
	/** The viewer's country, when it is known. */
	region: string | null;
}) {
	useListingDetailScrollReset({ listingId: artist.id, view: "artist" });
	// The page is sent without the photo when it takes too long to find.
	const late = useMusicResource<ArtistAbout>(
		artist.about ? null : `artists/${artist.id}/about`,
	);
	const about = artist.about ?? late.data;
	// Singles, guest spots and videos take longer, so the page starts without them.
	const { data: catalogue, status } = useMusicResource<ArtistCatalogue>(
		`artists/${artist.id}/catalogue`,
	);
	const isLoading = !catalogue && status !== "error";
	const isEmpty =
		!isLoading &&
		[
			catalogue?.albums ?? artist.albums,
			catalogue?.singles ?? artist.eps,
			catalogue?.live ?? [],
			catalogue?.other ?? artist.other,
			catalogue?.appearsOn ?? [],
		].every((releases) => releases.length === 0);
	const covers = [...artist.albums, ...artist.eps, ...artist.other]
		.filter((album) => album.coverUrl)
		.slice(0, 3);

	return (
		<MusicDetailShell
			coverUrl={covers[0]?.coverUrl ?? null}
			colorFrom={about?.banner?.url ?? about?.photo?.url}
			banner={<ArtistBanner about={about} />}
			header={<MusicDetailTopBar title={artist.name} />}
			hero={<ArtistHero artist={artist} about={about} covers={covers} />}
			credits={about ? <ArtistCredits about={about} /> : null}
		>
			<div className="flex flex-col gap-12">
				{isLoading || catalogue?.latest ? (
					<ArtistLatest release={catalogue?.latest ?? null} />
				) : null}
				<ArtistTopSongsSection artistId={artist.id} />
				<ArtistLibrarySection artistId={artist.id} />
				<ArtistEvents
					artistId={artist.id}
					artistName={artist.name}
					region={region}
				/>
				<ArtistShelf
					title="Albums"
					releases={catalogue?.albums ?? artist.albums}
				/>
				<ArtistShelf
					title="Singles and EPs"
					releases={catalogue?.singles ?? artist.eps}
					withType
				/>
				<ArtistVideos
					videos={catalogue?.videos ?? []}
					access={catalogue?.explicitAccess ?? "sign-in"}
				/>
				<ArtistShelf title="Live albums" releases={catalogue?.live ?? []} />
				<ArtistShelf
					title={catalogue ? "Compilations and more" : "Live and more"}
					releases={catalogue?.other ?? artist.other}
				/>
				<ArtistShelf title="Appears on" releases={catalogue?.appearsOn ?? []} />
				{isEmpty ? (
					<p className="py-10 text-center text-muted-foreground text-sm">
						No releases yet
					</p>
				) : null}
			</div>
		</MusicDetailShell>
	);
}
