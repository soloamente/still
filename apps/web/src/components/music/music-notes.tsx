"use client";

import { Button } from "@still/ui/components/button";
import { ShimmerBone } from "@still/ui/components/skeleton-shimmer";
import IconHeartFilled from "@still/ui/icons/heart-filled";
import Link from "next/link";
import { useState } from "react";

import { FeedPersonAvatar } from "@/components/feed/feed-person-avatar";
import { LoadFailure } from "@/components/music/load-failure";
import { formatTimeAgoLabel } from "@/lib/format";
import { formatStoredLogRatingDisplay } from "@/lib/log-rating";
import {
	type MusicTarget,
	musicRequest,
	useMusicResource,
} from "@/lib/music/music-client";
import { FORMAT_LABELS } from "@/lib/music/music-format";
import type { MusicNote } from "@/lib/music/music-types";
import { toast } from "@/lib/toast";

type NotesPage = { notes: MusicNote[]; hasMore: boolean; nextOffset: number };

function Note({ note }: { note: MusicNote }) {
	const name = note.displayName ?? note.handle;
	const score = formatStoredLogRatingDisplay(note.rating);
	const facts = [
		note.isOwn ? "You" : null,
		note.format ? FORMAT_LABELS[note.format] : null,
		formatTimeAgoLabel(note.listenedAt),
	].filter(Boolean);
	return (
		<li className="flex flex-col gap-4 rounded-[1.75rem] bg-background p-5">
			<div className="flex items-center gap-3">
				<FeedPersonAvatar
					person={{
						user: null,
						profile: { handle: note.handle, displayName: name },
					}}
					size="sm"
				/>
				<div className="min-w-0 flex-1 leading-snug">
					<Link
						href={`/profile/${note.handle}`}
						className="block w-fit max-w-full truncate rounded-sm font-medium text-foreground text-sm outline-none focus-visible:ring-2 focus-visible:ring-foreground"
					>
						{name}
					</Link>
					<p className="truncate text-muted-foreground text-xs">
						{facts.join(" · ")}
					</p>
				</div>
				{note.liked ? (
					<>
						<IconHeartFilled size="16px" className="text-red-500" aria-hidden />
						<span className="sr-only">Favorite</span>
					</>
				) : null}
				{score ? (
					<span className="font-semibold text-2xl text-foreground tabular-nums tracking-tight">
						<span className="sr-only">Rated </span>
						{score}
					</span>
				) : null}
			</div>
			<p className="whitespace-pre-line text-pretty text-foreground/85 leading-relaxed">
				{note.note}
			</p>
		</li>
	);
}

/** What people wrote in their logs. Remount with a new `key` to load it again. */
export function MusicNotes({
	target,
	onWrite,
}: {
	target: MusicTarget;
	onWrite: () => void;
}) {
	const query =
		"albumId" in target
			? `albumId=${target.albumId}`
			: `songId=${target.songId}`;
	const { data, status, reload } = useMusicResource<NotesPage>(
		`notes?${query}`,
	);
	const [more, setMore] = useState<NotesPage | null>(null);
	const [isLoadingMore, setIsLoadingMore] = useState(false);

	if (status === "error") {
		return <LoadFailure what="notes" onRetry={reload} />;
	}
	if (!data) {
		return (
			<div aria-busy="true" className="flex flex-col gap-3">
				<p className="sr-only">Loading notes</p>
				<ShimmerBone className="h-32 rounded-[1.75rem]" />
				<ShimmerBone className="h-32 rounded-[1.75rem]" />
			</div>
		);
	}
	const last = more ?? data;
	const notes = [...data.notes, ...(more?.notes ?? [])];

	async function loadMore() {
		setIsLoadingMore(true);
		try {
			const page = await musicRequest<NotesPage>(
				`notes?${query}&offset=${last.nextOffset}`,
			);
			setMore({ ...page, notes: [...(more?.notes ?? []), ...page.notes] });
		} catch {
			toast.failed("Couldn't load more notes", loadMore);
		} finally {
			setIsLoadingMore(false);
		}
	}

	if (notes.length === 0) {
		return (
			<div className="flex flex-col items-center gap-4 py-14 text-center">
				<p className="font-medium text-foreground">No notes yet</p>
				<Button type="button" size="pill" onClick={onWrite}>
					Write a note
				</Button>
			</div>
		);
	}
	return (
		<div className="flex flex-col items-center gap-4">
			<ul className="flex w-full flex-col gap-3">
				{notes.map((note) => (
					<Note key={note.id} note={note} />
				))}
			</ul>
			{last.hasMore ? (
				<Button
					type="button"
					size="pill"
					className="min-w-32"
					disabled={isLoadingMore}
					onClick={() => void loadMore()}
				>
					Load more
				</Button>
			) : null}
		</div>
	);
}
