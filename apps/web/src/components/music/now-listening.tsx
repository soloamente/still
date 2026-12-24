"use client";

import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import { useEffect } from "react";

import { CoverImage, PlayingBars } from "@/components/music/album-sleeve";
import { ProviderMark } from "@/components/music/music-marks";
import { startVisiblePoll } from "@/lib/document-visibility";
import { useMusicResource } from "@/lib/music/music-client";
import { type NowListening, PROVIDER_NAMES } from "@/lib/music/music-types";

const POLL_MS = 45_000;

/** The song playing on a connected service, or null. `path` null asks nothing. */
export function useNowListening(path: string | null): NowListening | null {
	const { data, reload } = useMusicResource<{ now: NowListening | null }>(path);
	useEffect(() => {
		if (!path) return;
		return startVisiblePoll(reload, POLL_MS);
	}, [path, reload]);
	return data?.now ?? null;
}

/**
 * One song with its service. Spotify asks that covers stay whole and link back
 * to the song, so the cover is a plain square and the mark is a link.
 */
export function NowListeningRow({
	now,
	className,
}: {
	now: NowListening;
	className?: string;
}) {
	const service = PROVIDER_NAMES[now.provider];
	return (
		<div
			className={cn(
				"flex min-w-0 items-center gap-3 rounded-2xl p-2.5 pr-4 text-left",
				className,
			)}
		>
			<span className="size-14 shrink-0 overflow-hidden rounded-[4px]">
				<CoverImage coverUrl={now.coverUrl} size={250} />
			</span>
			<div className="min-w-0 flex-1">
				<p className="flex items-center gap-2 text-muted-foreground text-xs">
					<PlayingBars className="h-2.5 w-3" />
					Listening now
				</p>
				<p className="truncate font-medium text-foreground">
					{now.albumId ? (
						<Link
							href={`/music/albums/${now.albumId}`}
							className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-foreground"
						>
							{now.title}
						</Link>
					) : (
						now.title
					)}
				</p>
				<p className="truncate text-muted-foreground text-sm">
					{now.artistName}
				</p>
			</div>
			{now.url ? (
				<a
					href={now.url}
					target="_blank"
					rel="noreferrer"
					aria-label={`Open ${now.title} on ${service}`}
					className="flex size-10 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-foreground"
				>
					<ProviderMark provider={now.provider} className="size-6" />
				</a>
			) : (
				<ProviderMark provider={now.provider} className="size-6" />
			)}
		</div>
	);
}

/** On a profile: what this person is playing, for people allowed to see it. */
export function ProfileNowListening({ handle }: { handle: string }) {
	const now = useNowListening(`listening/of/${encodeURIComponent(handle)}`);
	if (!now) return null;
	return (
		<NowListeningRow
			now={now}
			className="mx-auto mt-3 w-full max-w-md bg-background"
		/>
	);
}
