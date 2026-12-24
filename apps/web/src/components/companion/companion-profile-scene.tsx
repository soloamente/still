import { cn } from "@still/ui/lib/utils";
import { type MotionValue, motion } from "motion/react";
import Image from "next/image";
import type { CSSProperties, RefObject } from "react";

import { landingCoverUrl } from "@/app/_marketing/landing-cover";
import {
	LANDING_BODY_CLASS,
	LANDING_HEADING_CLASS,
} from "@/app/_marketing/landing-section";
import {
	COMPANION_EXAMPLE,
	COMPANION_SERVICES,
	COMPANION_STATUS,
} from "@/lib/companion-page-copy";
import { formatCompanionClock } from "@/lib/discord-activity-display";

import type { FadeStyle } from "./companion-story";

const { person, profile } = COMPANION_STATUS;

/** A Sense profile: the picture is its banner and its colour. */
export function CompanionProfileScene({
	slotRef,
	shown,
}: {
	/** Where the moving picture lands. */
	slotRef: RefObject<HTMLDivElement | null>;
	shown: MotionValue<number>;
}) {
	const style = { "--shown": shown } as FadeStyle;
	return (
		<section
			aria-labelledby="companion-profile-heading"
			style={{ "--scene-tone": profile.pageTone } as CSSProperties}
			className="companion-scene z-30 overflow-clip rounded-b-[2rem] pb-12 sm:rounded-b-[3rem] lg:mt-20 lg:pb-20"
		>
			<div
				ref={slotRef}
				className="absolute inset-x-0 top-0 h-[36svh] sm:h-[44svh]"
			>
				<Image
					src={COMPANION_EXAMPLE.picture}
					alt=""
					fill
					sizes="100vw"
					className="companion-still-picture object-cover object-[50%_70%]"
				/>
			</div>
			<motion.div
				aria-hidden
				style={{
					...style,
					backgroundImage: `linear-gradient(to top, ${profile.pageTone}, transparent 55%)`,
				}}
				className="companion-fade absolute inset-x-0 top-0 h-[calc(36svh+1px)] sm:h-[calc(44svh+1px)]"
			/>
			<motion.div
				style={{ ...style, "--rise": "24px" } as FadeStyle}
				className="companion-fade relative flex flex-col items-center px-4 pt-[calc(36svh-3.5rem)] text-center font-sans sm:pt-[calc(44svh-4.5rem)]"
			>
				<div className="relative size-28 overflow-hidden rounded-full sm:size-36">
					<Image
						src={person.portrait}
						alt=""
						fill
						sizes="144px"
						className="object-cover"
					/>
				</div>
				<p className="mt-3 font-semibold text-3xl text-foreground tracking-tight sm:text-5xl">
					{person.fullName}
				</p>
				<WatchingRow />
				<h2
					id="companion-profile-heading"
					className={cn(LANDING_HEADING_CLASS, "mt-7 sm:mt-10")}
				>
					{profile.heading}
				</h2>
				<p className={cn(LANDING_BODY_CLASS, "mt-2 sm:mt-3")}>{profile.body}</p>
			</motion.div>
		</section>
	);
}

/** Drawn like the app's own row (`profile-discord-activity-row.tsx`), at rest. */
function WatchingRow() {
	const { title, episode, episodeName, service, durationSec } =
		COMPANION_EXAMPLE;
	const [show] = COMPANION_SERVICES;
	return (
		<div className="mt-5 flex w-full max-w-[34rem] gap-3 rounded-3xl bg-background p-3 text-left sm:gap-4">
			<div className="relative aspect-2/3 h-28 shrink-0 overflow-hidden rounded-xl">
				<Image
					src={landingCoverUrl({ kind: "tmdb", ...show })}
					alt=""
					fill
					sizes="96px"
					className="object-cover"
				/>
			</div>
			<div className="flex min-w-0 flex-1 flex-col justify-between py-1 pr-1">
				<div>
					<p className="text-foreground/70 text-sm">
						{COMPANION_STATUS.watching}
					</p>
					<p className="truncate font-semibold text-foreground text-lg tracking-tight">
						{title}
					</p>
					<p className="truncate text-foreground/70 text-sm">
						{episode} - {episodeName} on {service}
					</p>
				</div>
				<div className="flex items-center gap-2.5 text-foreground text-xs tabular-nums">
					<span>{formatCompanionClock(profile.positionSec)}</span>
					<span className="h-1 flex-1 overflow-hidden rounded-full bg-foreground/15">
						<span
							className="block h-full rounded-full bg-foreground"
							style={{ width: `${(profile.positionSec / durationSec) * 100}%` }}
						/>
					</span>
					<span className="text-foreground/70">
						{formatCompanionClock(durationSec)}
					</span>
				</div>
			</div>
		</div>
	);
}
