"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { toast } from "@/lib/toast";
import { musicRequest } from "./music-client";

/** Services have their own ids, so the Sense song is found when it is opened. */
export function useOpenSong(song: {
	title: string;
	artistName: string;
	albumTitle?: string | null;
}) {
	const router = useRouter();
	const [isOpening, setIsOpening] = useState(false);

	async function open() {
		setIsOpening(true);
		try {
			const query = new URLSearchParams({
				title: song.title,
				artist: song.artistName,
				...(song.albumTitle ? { album: song.albumTitle } : {}),
			});
			const found = await musicRequest<{ song: { id: string } | null }>(
				`listening/song?${query}`,
			);
			if (found.song) router.push(`/music/songs/${found.song.id}`);
			else toast.message(`${song.title} isn't in the catalogue yet`);
		} catch {
			toast.failed("Couldn't open this song", open);
		} finally {
			setIsOpening(false);
		}
	}

	return { open, isOpening };
}
