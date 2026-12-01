"use client";

import IconCircleXmarkFill from "@still/ui/icons/circle-xmark-fill";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { APP_MODAL_OVERLAY_CLASS } from "@/lib/app-modal-layer";

export type GameMediaItem =
	| { kind: "hls"; url: string; title: string }
	| { kind: "youtube"; videoId: string; title: string }
	| { kind: "clip"; mp4Url: string; webmUrl: string | null; title: string }
	| { kind: "image"; url: string; title: string };

function HlsVideo({ url, title }: { url: string; title: string }) {
	const ref = useRef<HTMLVideoElement>(null);
	useEffect(() => {
		const video = ref.current;
		if (!video) return;
		// Safari plays HLS natively; everyone else loads hls.js on demand.
		if (video.canPlayType("application/vnd.apple.mpegurl")) {
			video.src = url;
			return;
		}
		let destroyed = false;
		let hls: { destroy(): void } | null = null;
		import("hls.js")
			.then(({ default: Hls }) => {
				if (destroyed || !Hls.isSupported()) return;
				const instance = new Hls();
				instance.loadSource(url);
				instance.attachMedia(video);
				hls = instance;
			})
			.catch((error: unknown) =>
				console.error("[games] hls.js failed to load", error),
			);
		return () => {
			destroyed = true;
			hls?.destroy();
		};
	}, [url]);
	return (
		<video
			ref={ref}
			className="size-full bg-black object-contain"
			controls
			autoPlay
			playsInline
			aria-label={title}
		>
			<track kind="captions" />
		</video>
	);
}

function PlayerBody({ item }: { item: GameMediaItem }) {
	switch (item.kind) {
		case "hls":
			return <HlsVideo url={item.url} title={item.title} />;
		case "youtube":
			return (
				<iframe
					className="size-full"
					src={`https://www.youtube-nocookie.com/embed/${item.videoId}?autoplay=1`}
					title={item.title}
					allow="autoplay; encrypted-media; picture-in-picture"
					allowFullScreen
				/>
			);
		case "clip":
			return (
				<video
					className="size-full bg-black object-contain"
					autoPlay
					loop
					muted
					playsInline
					controls
					aria-label={item.title}
				>
					{item.webmUrl ? (
						<source src={item.webmUrl} type="video/webm" />
					) : null}
					<source src={item.mp4Url} type="video/mp4" />
				</video>
			);
		case "image":
			return (
				// biome-ignore lint/performance/noImgElement: Steam/IGDB full-size stills, already sized by the CDN.
				<img
					src={item.url}
					alt={item.title}
					className="size-full object-contain"
				/>
			);
	}
}

/** Full-screen viewer above the app chrome; Escape or the close pill dismisses. */
export function GameMediaPlayer({
	item,
	onClose,
}: {
	item: GameMediaItem | null;
	onClose: () => void;
}) {
	useEffect(() => {
		if (!item) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [item, onClose]);

	if (!item || typeof document === "undefined") return null;
	return createPortal(
		<div
			className={APP_MODAL_OVERLAY_CLASS}
			role="dialog"
			aria-modal="true"
			aria-label={item.title}
		>
			<div className="relative aspect-video w-[min(100vw,90rem)] overflow-hidden md:rounded-[1.5rem]">
				<PlayerBody item={item} />
				<button
					type="button"
					onClick={onClose}
					className="absolute top-3 right-3 inline-flex size-10 items-center justify-center rounded-full bg-background/80 text-foreground"
					aria-label="Close"
				>
					<IconCircleXmarkFill className="size-5" aria-hidden />
				</button>
			</div>
		</div>,
		document.body,
	);
}
