"use client";

import { PictureRail } from "@/components/home/picture-rail";
import {
	rotationAlbum,
	SyncedAlbumTile,
} from "@/components/music/synced-music";
import { useMusicResource } from "@/lib/music/music-client";
import type { Rotation } from "@/lib/music/music-types";

/** Signed in only: the albums played often lately. */
export function MusicLobbyTop() {
	const rotation = useMusicResource<Rotation>("me/rotation");
	const albums = rotation.data?.albums ?? [];

	if (albums.length === 0) return null;
	const keyed = albums.map((album) => ({
		key: `${album.title}|${album.artistName}`,
		album: rotationAlbum(album),
	}));
	return (
		<PictureRail
			heading="In rotation"
			noun="albums"
			contentKey={keyed.map(({ key }) => key).join()}
			bleed
		>
			{keyed.map(({ key, album }) => (
				<div key={key} className="mr-5 w-40 shrink-0 sm:w-48">
					<SyncedAlbumTile album={album} isInLibrary={false} />
				</div>
			))}
		</PictureRail>
	);
}
