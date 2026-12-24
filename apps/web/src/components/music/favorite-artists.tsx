"use client";

import { buttonVariants } from "@still/ui/components/button";
import { BellGlyph18 } from "@still/ui/icons/nucleo-ui/BellGlyph18";
import { UserGlyph18 } from "@still/ui/icons/nucleo-ui/UserGlyph18";
import Link from "next/link";

import { LoadFailure } from "@/components/music/load-failure";
import { useMusicResource } from "@/lib/music/music-client";
import type { FavoriteArtist } from "@/lib/music/music-types";

const GRID_CLASS =
	"grid grid-cols-3 gap-x-4 gap-y-8 px-2 pb-8 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8";
const SKELETONS = [0, 1, 2, 3, 4, 5];

function ArtistPortrait({ artist }: { artist: FavoriteArtist }) {
	return (
		<li>
			<Link
				href={`/music/artists/${artist.id}`}
				className="flex flex-col items-center gap-3 rounded-2xl text-center outline-none focus-visible:ring-2 focus-visible:ring-foreground"
			>
				<span className="flex aspect-square w-full max-w-36 items-center justify-center overflow-hidden rounded-full bg-background text-muted-foreground">
					{artist.photoUrl ? (
						// biome-ignore lint/performance/noImgElement: already sized by Wikimedia
						<img
							src={artist.photoUrl}
							alt=""
							loading="lazy"
							decoding="async"
							draggable={false}
							className="size-full object-cover object-[50%_20%]"
						/>
					) : (
						<UserGlyph18 aria-hidden className="size-1/4" />
					)}
				</span>
				<span className="flex max-w-full items-center gap-1.5 font-medium text-foreground text-sm">
					<span className="truncate">{artist.name}</span>
					{artist.alertsEnabled ? (
						<>
							<BellGlyph18
								aria-hidden
								className="size-3.5 shrink-0 text-muted-foreground"
							/>
							<span className="sr-only">Alerts on</span>
						</>
					) : null}
				</span>
			</Link>
		</li>
	);
}

/** Diary → Music → Artists. */
export function FavoriteArtists() {
	const { data, status, reload } =
		useMusicResource<FavoriteArtist[]>("me/artists");
	if (status === "error" && !data) {
		return <LoadFailure what="your artists" onRetry={reload} />;
	}
	if (!data) {
		return (
			<div aria-hidden className={GRID_CLASS}>
				{SKELETONS.map((slot) => (
					<span
						key={slot}
						className="mx-auto aspect-square w-full max-w-36 animate-pulse rounded-full bg-background/50 motion-reduce:animate-none"
					/>
				))}
			</div>
		);
	}
	if (data.length === 0) {
		return (
			<div className="flex flex-1 flex-col items-center justify-center gap-4 py-20 text-center">
				<div className="flex flex-col gap-2">
					<p className="font-medium text-foreground">No favorite artists yet</p>
					<p className="max-w-sm text-pretty text-muted-foreground text-sm">
						Favorite an artist on their page to keep them here.
					</p>
				</div>
				<Link
					href="/music"
					className={buttonVariants({ size: "pill", variant: "secondary" })}
				>
					Browse music
				</Link>
			</div>
		);
	}
	return (
		<ul className={GRID_CLASS}>
			{data.map((artist) => (
				<ArtistPortrait key={artist.id} artist={artist} />
			))}
		</ul>
	);
}
