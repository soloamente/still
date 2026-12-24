"use client";

import Link from "next/link";

import {
	ALBUM_GRID_CLASS,
	AlbumGrid,
	AlbumSkeletons,
} from "@/components/music/album-grid";
import { LoadFailure } from "@/components/music/load-failure";
import { useMusicResource } from "@/lib/music/music-client";
import type { AlbumCard } from "@/lib/music/music-types";

/** Saved → Listen later. */
export function SavedAlbumsGrid() {
	const { data, status, reload } = useMusicResource<{ albums: AlbumCard[] }>(
		"me/saved",
	);
	if (status === "error" && !data) {
		return <LoadFailure what="Listen later" onRetry={reload} />;
	}
	if (!data) {
		return (
			<div className={ALBUM_GRID_CLASS} aria-busy="true">
				<AlbumSkeletons />
			</div>
		);
	}
	if (data.albums.length === 0) {
		return (
			<div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
				<p className="font-medium text-foreground">No albums saved yet</p>
				<Link
					href="/music"
					className="rounded-full bg-background px-5 py-2.5 font-medium text-foreground text-sm outline-none focus-visible:ring-2 focus-visible:ring-foreground"
				>
					Browse music
				</Link>
			</div>
		);
	}
	return <AlbumGrid albums={data.albums} />;
}
