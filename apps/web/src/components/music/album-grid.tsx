"use client";

import { ShimmerBone } from "@still/ui/components/skeleton-shimmer";
import { cn } from "@still/ui/lib/utils";

import { CataloguePosterGroup } from "@/components/catalogue/catalogue-poster-group";
import { AlbumTile, type AlbumTileState } from "@/components/music/album-tile";
import { authClient } from "@/lib/auth-client";
import { useMusicResource } from "@/lib/music/music-client";
import type {
	AlbumCard,
	MusicLogStatus,
	MusicProvider,
} from "@/lib/music/music-types";

/** Roomier than the poster grid: names sit under each sleeve and records slide out. */
export const ALBUM_GRID_CLASS =
	"relative isolate grid grid-cols-2 gap-x-5 gap-y-8 overflow-visible px-4 py-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6";

const STATES_MAX = 48;
const SKELETON_KEYS = Array.from({ length: 12 }, (_, i) => `sleeve-${i}`);

export function AlbumSkeletons({ count = 12 }: { count?: number }) {
	return SKELETON_KEYS.slice(0, count).map((key) => (
		<div key={key} aria-hidden>
			<ShimmerBone className="aspect-square w-full rounded-xl" />
			<ShimmerBone className="mt-3 h-3.5 w-3/4 rounded-full" />
			<ShimmerBone className="mt-2 h-3.5 w-1/2 rounded-full" />
		</div>
	));
}

type AlbumStates = {
	logged: {
		id: string;
		rating: number | null;
		status: MusicLogStatus | null;
	}[];
	saved: string[];
	library: { id: string; provider: MusicProvider }[];
};

function useAlbumStates(albums: AlbumCard[], isEnabled: boolean) {
	const ids = albums.slice(0, STATES_MAX).map((album) => album.id);
	const { data } = useMusicResource<AlbumStates>(
		isEnabled && ids.length > 0 ? `me/states?ids=${ids.join(",")}` : null,
	);
	return (id: string): AlbumTileState => {
		const logged = data?.logged.find((entry) => entry.id === id);
		return {
			rating: logged?.rating,
			status: logged?.status,
			isSaved: data?.saved.includes(id),
			libraryOn: data?.library.find((entry) => entry.id === id)?.provider,
		};
	};
}

/** One page of tiles, with what the viewer did with each. */
export function AlbumTiles({
	albums,
	priorityCount = 0,
	withType = false,
}: {
	albums: AlbumCard[];
	priorityCount?: number;
	withType?: boolean;
}) {
	const { data: session } = authClient.useSession();
	const stateOf = useAlbumStates(albums, Boolean(session?.user));
	return albums.map((album, index) => (
		<AlbumTile
			key={album.id}
			album={album}
			state={stateOf(album.id)}
			withType={withType}
			priority={index < priorityCount}
		/>
	));
}

export function AlbumGrid({
	albums,
	withType,
	className,
}: {
	albums: AlbumCard[];
	withType?: boolean;
	className?: string;
}) {
	const pages = Array.from(
		{ length: Math.ceil(albums.length / STATES_MAX) },
		(_, page) => albums.slice(page * STATES_MAX, (page + 1) * STATES_MAX),
	);
	return (
		<CataloguePosterGroup className={cn(ALBUM_GRID_CLASS, className)}>
			{pages.map((page) => (
				<AlbumTiles key={page[0]?.id} albums={page} withType={withType} />
			))}
		</CataloguePosterGroup>
	);
}
