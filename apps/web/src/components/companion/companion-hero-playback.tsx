"use client";

import { useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { COMPANION_EXAMPLE } from "@/lib/companion-page-copy";
import { companionLogSec, companionStartSec } from "@/lib/companion-player";
import { formatCompanionClock } from "@/lib/discord-activity-display";

import { CompanionNotice } from "./companion-notice";

const TICK_MS = 40;
/** How long the run from the start to the log takes. */
const RUN_MS = 4500;
/** The run stops this far past the log. */
const SETTLE_SEC = 3;
const END_SEC = COMPANION_EXAMPLE.durationSec;
const START_SEC = companionStartSec(END_SEC);
const REST_SEC = companionLogSec(END_SEC) + SETTLE_SEC;
const RUN_STEP_SEC = ((REST_SEC - START_SEC) / RUN_MS) * TICK_MS;

/**
 * The end of the episode: the bar hurries to the moment the extension logs it
 * and stops there. Without motion it opens on that moment.
 */
export function CompanionHeroPlayback({
	onRate,
}: {
	onRate: (rating: number) => void;
}) {
	const isStill = useReducedMotion() ?? false;
	const ref = useRef<HTMLDivElement>(null);
	const isOnScreen = useInView(ref);
	const [positionSec, setPositionSec] = useState(START_SEC);
	const isRunning = positionSec < REST_SEC;

	useEffect(() => {
		if (!isOnScreen || !isRunning) return;
		if (isStill) {
			setPositionSec(REST_SEC);
			return;
		}
		const timer = window.setInterval(
			() =>
				setPositionSec((current) => Math.min(REST_SEC, current + RUN_STEP_SEC)),
			TICK_MS,
		);
		return () => window.clearInterval(timer);
	}, [isOnScreen, isRunning, isStill]);

	return (
		<div ref={ref} className="mt-auto flex flex-col gap-4 pt-4 sm:gap-7">
			{/* Room for the tallest notice, so nothing moves when it arrives. */}
			<div className="flex min-h-48 items-end justify-center sm:justify-end">
				<CompanionNotice positionSec={positionSec} onRate={onRate} />
			</div>
			<PlayerBar positionSec={Math.floor(positionSec)} />
		</div>
	);
}

/** Stands in for the player's own controls, so the picture reads as playing. */
function PlayerBar({ positionSec }: { positionSec: number }) {
	const { title, episode, episodeName, durationSec } = COMPANION_EXAMPLE;
	return (
		<div aria-hidden className="font-sans text-foreground text-sm">
			<div className="h-1 overflow-hidden rounded-full bg-foreground/25">
				<div
					className="h-full origin-left rounded-full bg-foreground"
					style={{ transform: `scaleX(${positionSec / durationSec})` }}
				/>
			</div>
			<div className="mt-3 flex justify-between gap-4">
				<p className="truncate font-medium">
					{title}{" "}
					<span className="text-foreground/75">
						{episode} {episodeName}
					</span>
				</p>
				<p className="shrink-0 text-foreground/75 tabular-nums">
					{formatCompanionClock(positionSec)} /{" "}
					{formatCompanionClock(durationSec)}
				</p>
			</div>
		</div>
	);
}
