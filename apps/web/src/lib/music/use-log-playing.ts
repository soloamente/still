"use client";

import { useRef, useState } from "react";

import { useMusicQuickLog } from "@/components/music/music-quick-log-sheet";
import { formatStoredLogRatingDisplay } from "@/lib/log-rating";
import { toast } from "@/lib/toast";
import {
	MusicRequestError,
	musicRequest,
	saveMusicLog,
	useMusicResource,
} from "./music-client";
import { isOwned } from "./music-format";
import type { MusicLog, SyncedState } from "./music-types";

export type PlayingSongName = {
	title: string;
	artistName: string;
	albumTitle?: string | null;
	coverUrl: string | null;
	/** The service's own heart, when it says. */
	isFavorite?: boolean;
};

type SongMatch = {
	song: { id: string; title: string; artistName: string } | null;
	log: MusicLog | null;
};

/**
 * One press puts the playing song in the diary. The same button then opens the
 * log, for a score or a note, as it does at once for a song they already have. Key it by song, or an answer can land on the next.
 */
export function useLogPlaying(
	playing: PlayingSongName,
	/** Runs before the log opens, to close what is on top of it. */
	onOpen?: () => void,
) {
	const { title, artistName, albumTitle, coverUrl } = playing;
	const openLog = useMusicQuickLog((state) => state.open);
	const known = useMusicResource<SongMatch & { synced: SyncedState }>(
		`me/song-log?${new URLSearchParams({ title, artist: artistName })}`,
	);
	/** What was just saved, until the server's own answer has it. */
	const [saved, setSaved] = useState<SongMatch | null>(null);
	const [isBusy, setIsBusy] = useState(false);
	const match = known.data?.log ? known.data : saved;
	const synced: SyncedState = {
		isFavorite: Boolean(known.data?.synced.isFavorite || playing.isFavorite),
		libraryOn: known.data?.synced.libraryOn ?? null,
	};
	const isInLibrary = isOwned(synced);
	const lookup = useRef<Promise<SongMatch> | null>(null);

	function find(): Promise<SongMatch> {
		const query = new URLSearchParams({
			title,
			artist: artistName,
			...(albumTitle ? { album: albumTitle } : {}),
		});
		lookup.current ??= musicRequest<SongMatch>(`listening/song?${query}`);
		return lookup.current;
	}

	/** Finding a song takes a moment, so it starts when the pointer arrives. */
	function prepare() {
		// The press shows the error, and asks again.
		if (!match?.log) find().catch(() => {});
	}

	function open({ song, log }: SongMatch) {
		if (!song) return;
		onOpen?.();
		openLog({
			target: { songId: song.id },
			title: song.title,
			artistName: song.artistName,
			coverUrl,
			log,
			synced,
			onChange: (next) => setSaved(next ? { song, log: next } : null),
		});
	}

	async function press() {
		if (match?.log) return open(match);
		setIsBusy(true);
		let found: SongMatch | null = null;
		try {
			found = await find();
			if (!found.song) {
				toast.error("Sense doesn't have this song yet.");
				return;
			}
			// A song they already have is there to rate, not to add.
			if (found.log || isInLibrary) return open(found);
			const log = await saveMusicLog(
				{ songId: found.song.id },
				{ format: "streaming", listenedAt: new Date().toISOString() },
			);
			setSaved({ ...found, log });
		} catch (error) {
			if (found && error instanceof MusicRequestError && error.status === 403) {
				toast.error("Confirm your email to post publicly, or choose Private.");
				open(found);
				return;
			}
			toast.failed("Couldn't add this song to your diary", press);
		} finally {
			lookup.current = null;
			setIsBusy(false);
		}
	}

	const rating = match?.log?.rating;
	const loggedLabel =
		rating == null
			? "Rate song"
			: `Your score ${formatStoredLogRatingDisplay(rating)}`;
	return {
		label: match?.log || isInLibrary ? loggedLabel : "Log song",
		isLogged: Boolean(match?.log) || isInLibrary,
		isBusy,
		prepare,
		press: () => void press(),
	};
}
