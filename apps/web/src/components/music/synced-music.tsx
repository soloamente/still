"use client";

import { cn } from "@still/ui/lib/utils";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { AlbumSleeve } from "@/components/music/album-sleeve";
import { SyncedMark } from "@/components/music/synced-mark";
import { musicRequest, useMusicResource } from "@/lib/music/music-client";
import type {
	LibraryAlbum,
	LibrarySong,
	MusicConnection,
	MusicProvider,
	RecentPlay,
	Rotation,
} from "@/lib/music/music-types";
import { toast } from "@/lib/toast";

export type SyncedMusic = {
	albums: LibraryAlbum[];
	recent: RecentPlay[];
	songCounts: { provider: MusicProvider; count: number }[];
};

export function playsLabel(count: number | null): string | null {
	if (!count) return null;
	return `${count.toLocaleString("en-US")} ${count === 1 ? "play" : "plays"}`;
}

async function findSenseAlbum(album: LibraryAlbum): Promise<string | null> {
	// Played, but not in the library: found by its name.
	if (!album.externalId) {
		const query = new URLSearchParams({
			title: album.title,
			artist: album.artistName,
		});
		const found = await musicRequest<{ album: { id: string } | null }>(
			`listening/album?${query}`,
		);
		return found.album?.id ?? null;
	}
	const { albumId } = await musicRequest<{ albumId: string | null }>(
		"me/library/match",
		{
			method: "POST",
			body: { provider: album.provider, externalId: album.externalId },
		},
	);
	return albumId;
}

/** Albums in rotation, in the shape the synced tiles take. */
export const rotationAlbum = (
	album: Rotation["albums"][number],
): LibraryAlbum => ({ ...album, externalId: "", url: null, isRepeat: false });

/** Service albums are matched to the catalogue the first time one is opened. */
export function useOpenSyncedAlbum(album: LibraryAlbum) {
	const router = useRouter();
	const [isOpening, setIsOpening] = useState(false);

	async function open() {
		if (album.albumId) return router.push(`/music/albums/${album.albumId}`);
		setIsOpening(true);
		try {
			const albumId = await findSenseAlbum(album);
			if (albumId) router.push(`/music/albums/${albumId}`);
			else toast.message(`${album.title} isn't in the catalogue yet`);
		} catch {
			toast.failed("Couldn't open this album", open);
		} finally {
			setIsOpening(false);
		}
	}

	return { open, isOpening };
}

/** An album a connected service brought in. Opening it leads to its Sense page. */
export function SyncedAlbumTile({
	album,
	isInLibrary = true,
}: {
	album: LibraryAlbum;
	isInLibrary?: boolean;
}) {
	const { open, isOpening } = useOpenSyncedAlbum(album);

	return (
		<div className="min-w-0">
			<button
				type="button"
				aria-label={`${album.title} by ${album.artistName}`}
				aria-busy={isOpening || undefined}
				onClick={() => void open()}
				className={cn(
					"block w-full cursor-pointer rounded-xl outline-none transition-[scale,opacity] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-foreground active:scale-[0.98] motion-reduce:transition-none",
					isOpening && "opacity-60",
				)}
			>
				<AlbumSleeve coverUrl={album.coverUrl} record="none" />
			</button>
			<div className="mt-2.5 flex items-start gap-2 px-0.5">
				<div className="min-w-0 flex-1">
					<p className="truncate font-medium text-foreground text-sm">
						{album.title}
					</p>
					<p className="truncate text-muted-foreground text-sm">
						{[album.artistName, playsLabel(album.playCount)]
							.filter(Boolean)
							.join(" · ")}
					</p>
				</div>
				{isInLibrary ? (
					<SyncedMark
						provider={album.provider}
						title={album.title}
						url={album.url}
					/>
				) : null}
			</div>
		</div>
	);
}

type SongsPage = { songs: LibrarySong[]; hasMore: boolean; nextOffset: number };

/** Library songs, a page at a time as the end of the list comes near. */
export function useLibrarySongs(path: string | null) {
	const first = useMusicResource<SongsPage>(path);
	const [more, setMore] = useState<{ after: SongsPage; page: SongsPage }>();
	const [hasFailed, setHasFailed] = useState(false);
	const isLoading = useRef(false);
	// Pages read after an older first page are dropped with it.
	const extra = more && more.after === first.data ? more.page : null;
	const last = extra ?? first.data;

	const loadNext = useCallback(async () => {
		const start = first.data;
		if (!path || !start || !last?.hasMore || isLoading.current) return;
		isLoading.current = true;
		setHasFailed(false);
		try {
			const page = await musicRequest<SongsPage>(
				`${path}&offset=${last.nextOffset}`,
			);
			setMore({
				after: start,
				page: { ...page, songs: [...(extra?.songs ?? []), ...page.songs] },
			});
		} catch (error) {
			console.warn("[music] more library songs failed", error);
			setHasFailed(true);
		} finally {
			isLoading.current = false;
		}
	}, [path, first.data, last, extra]);

	const sentinelRef = useRef<HTMLDivElement>(null);
	const canLoad = Boolean(last?.hasMore) && !hasFailed;
	useEffect(() => {
		const sentinel = sentinelRef.current;
		if (!sentinel || !canLoad) return;
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.at(-1)?.isIntersecting) void loadNext();
			},
			{ rootMargin: "800px" },
		);
		observer.observe(sentinel);
		return () => observer.disconnect();
	}, [canLoad, loadNext]);

	return {
		songs: [...(first.data?.songs ?? []), ...(extra?.songs ?? [])],
		isLoading: path !== null && first.status === "loading" && !first.data,
		hasFailed: hasFailed || (first.status === "error" && !first.data),
		retry: first.data ? () => void loadNext() : first.reload,
		sentinelRef,
	};
}

const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

/** Services want their data kept fresh, so a day-old copy is read again. */
function useStaleSync(
	connections: MusicConnection[] | undefined,
	onSynced: () => void,
) {
	const hasRun = useRef(false);
	useEffect(() => {
		if (!connections || hasRun.current) return;
		hasRun.current = true;
		const stale = connections.filter(
			(entry) =>
				entry.isConnected &&
				entry.isAvailable &&
				!entry.needsReconnect &&
				// Cider has its own, see `cider-library-sync.tsx`.
				entry.provider !== "cider" &&
				Date.now() - new Date(entry.lastSyncedAt ?? 0).getTime() >
					STALE_AFTER_MS,
		);
		if (stale.length === 0) return;
		// The saved copy stays on screen, so a failure only needs a note in the log.
		void Promise.allSettled(
			stale.map(({ provider }) =>
				musicRequest(`connections/${provider}/sync`, { method: "POST" }),
			),
		).then((results) => {
			for (const result of results) {
				if (result.status === "rejected") {
					console.warn("[music] synced music refresh failed", result.reason);
				}
			}
			if (results.some((result) => result.status === "fulfilled")) onSynced();
		});
	}, [connections, onSynced]);
}

/** Everything connected services brought in, kept no more than a day old. */
export function useSyncedMusic() {
	const synced = useMusicResource<SyncedMusic>("me/library");
	const connections = useMusicResource<{ connections: MusicConnection[] }>(
		"connections",
	);
	useStaleSync(connections.data?.connections, synced.reload);
	return synced;
}
