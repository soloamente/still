"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import type { DiscArt, DiscScene } from "@/lib/music/disc-scene";
import { musicCoverUrl } from "@/lib/music/music-cover";
import { useWebGlEffectsAvailable } from "@/lib/use-web-gl-effects-available";

function discArt(coverUrl: string | null): DiscArt | null {
	const small = musicCoverUrl(coverUrl, 500);
	const large = musicCoverUrl(coverUrl, 1200);
	return small && large ? { small, large } : null;
}

/** Where the row is scrolled to, and the sizes the discs are drawn at. */
function measure(rail: HTMLElement) {
	const slots = rail.querySelectorAll<HTMLElement>("[data-suggestion-slot]");
	const first = slots[0];
	const last = slots[slots.length - 1];
	if (!first || !last) return null;
	const pitch =
		slots.length > 1
			? (last.offsetLeft - first.offsetLeft) / (slots.length - 1)
			: first.offsetWidth;
	return {
		pitch,
		position: rail.scrollLeft / pitch,
		width: rail.clientWidth,
		height: rail.clientHeight,
		disc: (first.firstElementChild as HTMLElement | null)?.offsetWidth ?? pitch,
	};
}

/**
 * The discs in 3D, drawn over the row's own flat ones. The row does all the
 * scrolling, snapping and clicking; this only follows it.
 */
export function DiscCanvas({
	covers,
	swap,
	railRef,
	startIndex,
	spinningIndex,
	isStill,
	onReadyChange,
}: {
	/** One per disc. Null is a disc without a print. */
	covers: (string | null)[];
	/** The disc that shows a song. Another `key` rolls a new disc in. */
	swap: { index: number; key: string } | null;
	railRef: RefObject<HTMLDivElement | null>;
	startIndex: number;
	spinningIndex: number | null;
	isStill: boolean;
	/** The flat discs hide once these are drawn, and return if they are lost. */
	onReadyChange: (isReady: boolean) => void;
}) {
	const isAvailable = useWebGlEffectsAvailable();
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const [scene, setScene] = useState<DiscScene | null>(null);
	const startRef = useRef(startIndex);
	const coversRef = useRef(covers);
	coversRef.current = covers;
	const count = covers.length;
	const onReadyRef = useRef(onReadyChange);
	onReadyRef.current = onReadyChange;

	useEffect(() => {
		const canvas = canvasRef.current;
		const rail = railRef.current;
		if (!isAvailable || !canvas || !rail || count === 0) return;
		let created: DiscScene | null = null;
		let isCancelled = false;
		const cleanups: (() => void)[] = [];

		import("@/lib/music/disc-scene")
			.then(({ createDiscScene }) => {
				if (isCancelled) return;
				const next = createDiscScene({
					canvas,
					covers: coversRef.current.map(discArt),
					position: measure(rail)?.position ?? startRef.current,
					isStill,
					onFirstArt: () => onReadyRef.current(true),
					onLost: () => onReadyRef.current(false),
				});
				created = next;

				let pitch = 0;
				// Read at the start of a frame, before the row writes its styles.
				const follow = () => {
					if (pitch > 0) next.setPosition(rail.scrollLeft / pitch);
				};
				rail.addEventListener("scroll", follow, { passive: true });
				const sizes = new ResizeObserver(() => {
					const size = measure(rail);
					if (!size) return;
					pitch = size.pitch;
					next.setPosition(size.position);
					next.resize(size);
				});
				sizes.observe(rail);
				const views = new IntersectionObserver(([entry]) =>
					next.setVisible(Boolean(entry?.isIntersecting)),
				);
				views.observe(rail);
				const lean = (event: PointerEvent) => {
					if (event.pointerType !== "mouse") return;
					const box = rail.getBoundingClientRect();
					next.setPointer(
						((event.clientX - box.left) / box.width) * 2 - 1,
						((event.clientY - box.top) / box.height) * 2 - 1,
					);
				};
				const rest = () => next.setPointer(0, 0);
				rail.addEventListener("pointermove", lean, { passive: true });
				rail.addEventListener("pointerleave", rest);
				cleanups.push(() => {
					rail.removeEventListener("scroll", follow);
					rail.removeEventListener("pointermove", lean);
					rail.removeEventListener("pointerleave", rest);
					sizes.disconnect();
					views.disconnect();
				});
				setScene(next);
			})
			.catch((error: unknown) => {
				// The flat discs are still there.
				console.warn("[music] 3D discs unavailable", error);
			});

		return () => {
			isCancelled = true;
			for (const cleanup of cleanups) cleanup();
			created?.dispose();
			setScene(null);
			onReadyRef.current(false);
		};
	}, [count, isAvailable, isStill, railRef]);

	// A new song changes one disc; the scene keeps running.
	const songKey = swap?.key ?? null;
	const songIndex = swap?.index ?? null;
	const shownSongRef = useRef(songKey);
	const coverKey = covers.join("\n");
	// biome-ignore lint/correctness/useExhaustiveDependencies: `coverKey` stands for the covers
	useEffect(() => {
		if (!scene) {
			shownSongRef.current = songKey;
			return;
		}
		const isNewSong = shownSongRef.current !== songKey;
		shownSongRef.current = songKey;
		if (isNewSong && songIndex !== null) {
			scene.swap(songIndex, discArt(coversRef.current[songIndex] ?? null));
		}
		coversRef.current.forEach((coverUrl, index) => {
			scene.setCover(index, discArt(coverUrl));
		});
	}, [scene, coverKey, songKey, songIndex]);

	useEffect(() => scene?.setSpinning(spinningIndex), [scene, spinningIndex]);

	if (!isAvailable) return null;
	return <canvas ref={canvasRef} aria-hidden className="disc-canvas" />;
}
