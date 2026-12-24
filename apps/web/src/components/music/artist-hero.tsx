"use client";

import { cn } from "@still/ui/lib/utils";
import { useState } from "react";

import { ListingDetailHeroSynopsis } from "@/components/detail/listing-detail-hero-synopsis";
import { AlbumSleeve } from "@/components/music/album-sleeve";
import { ArtistFavorite } from "@/components/music/artist-favorite";
import { ArtistServiceLinks } from "@/components/music/artist-service-links";
import { MusicHero } from "@/components/music/music-detail-shell";
import { MusicFacetBadge } from "@/components/music/music-facet-badge";
import type {
	AlbumCard,
	ArtistAbout,
	ArtistDetail,
	ArtistPhoto,
} from "@/lib/music/music-types";

const FAN = [
	"-rotate-6 translate-x-10 translate-y-2",
	"z-10",
	"rotate-6 -translate-x-10 translate-y-2",
];
const GENRES_SHOWN = 5;

/** A stage photo behind the name, or the portrait out of focus. */
export function ArtistBanner({ about }: { about: ArtistAbout | null }) {
	const picture = about?.banner ?? about?.photo;
	const [hasFailed, setHasFailed] = useState(false);
	if (!picture || hasFailed) return null;
	return (
		<div
			aria-hidden
			className="artist-banner pointer-events-none absolute inset-x-0 top-0 overflow-hidden rounded-t-[inherit]"
		>
			{/* biome-ignore lint/performance/noImgElement: already sized by Wikimedia */}
			<img
				src={picture.url}
				alt=""
				decoding="async"
				draggable={false}
				onError={() => setHasFailed(true)}
				className={cn(
					"size-full object-cover object-[50%_30%]",
					!about?.banner && "scale-125 opacity-60 blur-2xl",
				)}
			/>
		</div>
	);
}

function Portrait({ photo, name }: { photo: ArtistPhoto; name: string }) {
	return (
		<span className="mb-6 block size-40 overflow-hidden rounded-full bg-background sm:size-48">
			{/* biome-ignore lint/performance/noImgElement: already sized by Wikimedia */}
			<img
				src={photo.url}
				alt={name}
				decoding="async"
				draggable={false}
				className="size-full object-cover object-[50%_20%]"
			/>
		</span>
	);
}

function CoverFan({ covers }: { covers: AlbumCard[] }) {
	return (
		<div aria-hidden className="mb-8 flex justify-center">
			{covers.map((album, index) => (
				<div key={album.id} className={`w-32 sm:w-40 ${FAN[index]}`}>
					<AlbumSleeve
						coverUrl={album.coverUrl}
						size={250}
						record="none"
						priority
					/>
				</div>
			))}
		</div>
	);
}

export function ArtistHero({
	artist,
	about,
	covers,
}: {
	artist: ArtistDetail;
	about: ArtistAbout | null;
	/** Shown when there is no photo of them. */
	covers: AlbumCard[];
}) {
	const years = artist.beginYear
		? artist.endYear
			? `${artist.beginYear}–${artist.endYear}`
			: `Since ${artist.beginYear}`
		: null;
	const genres = artist.genres.slice(0, GENRES_SHOWN);
	return (
		<div className={cn(about?.banner && "pt-32 sm:pt-56")}>
			<MusicHero
				media={
					about?.photo ? (
						<Portrait photo={about.photo} name={artist.name} />
					) : covers.length === 3 ? (
						<CoverFan covers={covers} />
					) : null
				}
				title={artist.name}
				mark={about?.logo}
				// A person's years are their life, not a career.
				facts={[artist.area, artist.kind === "Group" ? years : null]}
				note={
					<>
						{about?.bio ? (
							<ListingDetailHeroSynopsis
								title={artist.name}
								overview={about.bio.text}
								posterUrl={about.photo?.url ?? null}
								kindLabel="Artist"
							/>
						) : null}
						{genres.length > 0 ? (
							<div className="mt-5 flex flex-wrap justify-center gap-2">
								{genres.map((genre) => (
									<MusicFacetBadge key={genre} facet="genre" name={genre} />
								))}
							</div>
						) : null}
					</>
				}
				actions={
					<div className="flex flex-col items-center gap-6">
						<ArtistFavorite artistId={artist.id} />
						<ArtistServiceLinks name={artist.name} links={artist.links} />
					</div>
				}
			/>
		</div>
	);
}
