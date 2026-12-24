import { type RefObject, useEffect, useState } from "react";

import {
	ensureYouTubeIframeApi,
	type YouTubePlayer,
} from "@/lib/youtube-iframe-api";

const READY_POLL_MS = 100;

/** Takes over a YouTube frame that is already on the page, once it answers. */
export function useYouTubePlayer(
	frameRef: RefObject<HTMLIFrameElement | null>,
	isEnabled: boolean,
): YouTubePlayer | null {
	const [player, setPlayer] = useState<YouTubePlayer | null>(null);

	useEffect(() => {
		if (!isEnabled) return;
		let timer = 0;
		let cancelled = false;
		ensureYouTubeIframeApi()
			.then((YT) => {
				const frame = frameRef.current;
				if (cancelled || !frame) return;
				const next = new YT.Player(frame, {});
				// Its methods appear only once the frame answers.
				timer = window.setInterval(() => {
					if (typeof next.getDuration !== "function") return;
					window.clearInterval(timer);
					setPlayer(next);
				}, READY_POLL_MS);
			})
			.catch((error: unknown) => {
				console.error("[theater] YouTube controls unavailable", error);
			});
		return () => {
			cancelled = true;
			window.clearInterval(timer);
			// React owns the frame, so it is not ours to destroy.
			setPlayer(null);
		};
	}, [frameRef, isEnabled]);

	return player;
}
