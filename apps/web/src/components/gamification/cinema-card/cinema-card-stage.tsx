"use client";

import { cn } from "@still/ui/lib/utils";
import {
	type KeyboardEvent,
	type Ref,
	useEffect,
	useImperativeHandle,
	useRef,
	useState,
} from "react";

import { CinemaCardStill } from "@/components/gamification/cinema-card/cinema-card-still";
import {
	type ArtworkBack,
	loadArtworkFont,
} from "@/lib/cinema-card/card-artwork";
import type { CardScene } from "@/lib/cinema-card/card-scene";
import { STAGE_BLEED } from "@/lib/cinema-card/card-shape";
import {
	CINEMA_CARD_MATERIALS,
	type CinemaCardLevelId,
} from "@/lib/cinema-card/levels";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { useWebGlEffectsAvailable } from "@/lib/use-web-gl-effects-available";

const NUDGE = 4.6;

const NUDGES: Record<string, [number, number]> = {
	ArrowLeft: [-NUDGE, 0],
	ArrowRight: [NUDGE, 0],
	ArrowUp: [0, -NUDGE],
	ArrowDown: [0, NUDGE],
};

export interface CinemaCardStageHandle {
	turn: () => void;
}

/** The card itself: 3D when the device can, the flat picture when it cannot. */
export function CinemaCardStage({
	id,
	upgradedFrom,
	back,
	backUp,
	onFace,
	ref,
}: {
	id: CinemaCardLevelId;
	/** Opens on this card and turns it into `id`. */
	upgradedFrom: CinemaCardLevelId | null;
	/** Keep the same object between renders: the scene is built from it. */
	back: ArtworkBack;
	backUp: boolean;
	onFace: (backUp: boolean) => void;
	ref: Ref<CinemaCardStageHandle>;
}) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const sceneRef = useRef<CardScene | null>(null);
	const latest = useRef({ id, upgradedFrom, onFace });
	const reduceMotion = usePrefersReducedMotion();
	const hasWebGl = useWebGlEffectsAvailable();
	const [failed, setFailed] = useState(false);
	const [ready, setReady] = useState(false);
	const isFlat = !hasWebGl || failed;

	useEffect(() => {
		latest.current = { id, upgradedFrom, onFace };
	});

	useEffect(() => {
		const canvas = canvasRef.current;
		if (isFlat || !canvas) return;
		let cancelled = false;
		let observer: ResizeObserver | null = null;

		void Promise.all([
			import("@/lib/cinema-card/card-scene"),
			loadArtworkFont(),
		])
			.then(([{ createCardScene }, family]) => {
				if (cancelled) return;
				const scene = createCardScene({
					canvas,
					family,
					back,
					still: reduceMotion,
					onFace: (next) => latest.current.onFace(next),
					onLost: () => setFailed(true),
				});
				sceneRef.current = scene;
				const { id: first, upgradedFrom: from } = latest.current;
				if (from) scene.upgrade(from, first);
				else scene.show(first);
				observer = new ResizeObserver(() => scene.resize());
				observer.observe(canvas);
				setReady(true);
			})
			.catch((error: unknown) => {
				console.error("[cinema-card] 3D view failed", error);
				if (!cancelled) setFailed(true);
			});

		return () => {
			cancelled = true;
			observer?.disconnect();
			sceneRef.current?.dispose();
			sceneRef.current = null;
			setReady(false);
		};
	}, [isFlat, reduceMotion, back]);

	const shownRef = useRef(id);
	useEffect(() => {
		if (shownRef.current === id) return;
		shownRef.current = id;
		sceneRef.current?.show(id);
	}, [id]);

	useImperativeHandle(ref, () => ({
		turn: () => {
			if (sceneRef.current) sceneRef.current.turn();
			else onFace(!backUp);
		},
	}));

	function onKeyDown(event: KeyboardEvent): void {
		const nudge = NUDGES[event.key];
		if (!nudge) return;
		event.preventDefault();
		sceneRef.current?.nudge(...nudge);
	}

	const label = `${CINEMA_CARD_MATERIALS[id].noun}, ${backUp ? "back" : "front"}`;

	return (
		<div className="relative h-[min(52svh,27rem,76vw)] w-full shrink-0 rounded-[2rem] has-focus-visible:ring-2 has-focus-visible:ring-white/70">
			{isFlat || !ready ? (
				<div className="absolute inset-0 grid place-items-center">
					{isFlat ? <span className="sr-only">{label}</span> : null}
					{/* Same size as the 3D card at rest, so nothing jumps when it takes over. */}
					<CinemaCardStill
						id={upgradedFrom && !isFlat ? upgradedFrom : id}
						back={backUp ? back : undefined}
						className="w-[min(80%,calc(min(52svh,27rem,76vw)*1.278))]"
					/>
				</div>
			) : null}
			{isFlat ? null : (
				<canvas
					ref={canvasRef}
					tabIndex={0}
					role="img"
					aria-label={`${label}. Arrow keys tilt it.`}
					onKeyDown={onKeyDown}
					style={{
						top: `${-STAGE_BLEED * 100}%`,
						height: `${(1 + STAGE_BLEED * 2) * 100}%`,
					}}
					className={cn(
						"absolute inset-x-0 w-full cursor-grab touch-none select-none outline-none data-dragging:cursor-grabbing",
						!ready && "opacity-0",
					)}
				/>
			)}
		</div>
	);
}
