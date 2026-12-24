"use client";

import { useSyncExternalStore } from "react";

import { finishTimeLabel } from "@/lib/listing-answers";

const TICK_MS = 30_000;

function subscribeToClock(onTick: () => void): () => void {
	const id = setInterval(onTick, TICK_MS);
	return () => clearInterval(id);
}

/** "Start now, finish by 10:41 PM", in the viewer's own time. */
export function ListingFinishTime({
	runtimeMinutes,
}: {
	runtimeMinutes: number;
}) {
	// The server doesn't know the viewer's clock, so it holds the line's place.
	const time = useSyncExternalStore(
		subscribeToClock,
		() => finishTimeLabel(new Date(), runtimeMinutes),
		() => null,
	);
	return (
		<span
			className={
				time ? "tabular-nums transition-opacity duration-200" : "opacity-0"
			}
		>
			Start now, finish by {time ?? "00:00"}
		</span>
	);
}
