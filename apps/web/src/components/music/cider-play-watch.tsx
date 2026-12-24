"use client";

import { useEffect } from "react";

import { authClient } from "@/lib/auth-client";
import {
	noteCiderFavorite,
	readCiderPlayer,
	useHasCider,
} from "@/lib/music/cider";
import { type Heard, hearSong } from "@/lib/music/cider-plays";
import { musicRequest } from "@/lib/music/music-client";

/** Asking Cider is a call to this computer, so it goes on in a background tab. */
const POLL_MS = 10_000;

/** Cider doesn't say when a song was played, so Sense notes it while it is open. */
export function CiderPlayWatch() {
	const { data: session } = authClient.useSession();
	const isOn = useHasCider() && Boolean(session?.user?.id);

	useEffect(() => {
		if (!isOn) return;
		let last: Heard | null = null;
		let hearted = "";
		async function listen() {
			const now = await readCiderPlayer().catch(() => null);
			if (!now) return;
			const { heard, isPlay } = hearSong(last, now);
			last = heard;
			if (now.isFavorite && hearted !== heard.key) {
				hearted = heard.key;
				noteCiderFavorite(now).catch((error: unknown) => {
					console.warn("[music] a favorite in Cider wasn't saved", error);
				});
			} else if (!now.isFavorite) hearted = "";
			if (!isPlay) return;
			try {
				const { isConnected } = await musicRequest<{ isConnected: boolean }>(
					"connections/cider/play",
					{
						method: "POST",
						body: {
							title: now.title,
							artistName: now.artistName,
							albumTitle: now.albumTitle,
							coverUrl: now.coverUrl,
							url: now.url,
						},
					},
				);
				// This browser's Cider belongs to another account.
				if (!isConnected) clearInterval(timer);
			} catch (error) {
				console.warn("[music] a play in Cider wasn't saved", error);
				last = { ...heard, isCounted: false };
			}
		}
		const timer = setInterval(() => void listen(), POLL_MS);
		return () => clearInterval(timer);
	}, [isOn]);

	return null;
}
