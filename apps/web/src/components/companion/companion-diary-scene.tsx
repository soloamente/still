import { cn } from "@still/ui/lib/utils";
import { type MotionValue, motion } from "motion/react";
import Image from "next/image";
import { type CSSProperties, type RefObject, useState } from "react";

import { LandingCover } from "@/app/_marketing/landing-cover";
import {
	COMPANION_DIARY,
	COMPANION_EXAMPLE,
	COMPANION_SERVICES,
} from "@/lib/companion-page-copy";

import { formatLogRatingDisplay } from "@/lib/log-rating";

import { CompanionScene } from "./companion-scene";
import type { FadeStyle } from "./companion-story";

const [LATEST, ...EARLIER] = COMPANION_SERVICES;

/** The episode as the newest diary entry, with the score given in the player. */
export function CompanionDiaryScene({
	slotRef,
	score,
	shown,
	posterShown,
	scoreShown,
}: {
	/** Where the moving picture lands. */
	slotRef: RefObject<HTMLDivElement | null>;
	score: number | null;
	shown: MotionValue<number>;
	posterShown: MotionValue<number>;
	/** The entry's own line, once the poster is in place. */
	scoreShown: MotionValue<number>;
}) {
	const [service, setService] = useState<string | null>(null);
	const dimClass = (name: string) =>
		cn(
			"transition-opacity duration-150",
			service && service !== name && "opacity-35",
		);

	return (
		<CompanionScene
			id="companion-diary-heading"
			heading={COMPANION_DIARY.heading}
			body={COMPANION_DIARY.body}
			shown={shown}
			className="z-30"
			visual={
				<div className="flex h-[min(40svh,66vw)] shrink-0 gap-2 sm:gap-3 lg:h-[min(64svh,44vw,60rem)]">
					<motion.div
						ref={slotRef}
						style={{ "--shown": posterShown } as FadeStyle}
						className="companion-fade relative aspect-2/3 h-full overflow-hidden rounded-xl sm:rounded-2xl"
					>
						<LandingCover
							item={{ kind: "tmdb", ...LATEST }}
							sizes="(min-width: 1024px) 30rem, 45vw"
							className={cn(
								"rounded-xl sm:rounded-2xl",
								dimClass(LATEST.service),
							)}
						/>
						<div
							className={cn(
								"absolute inset-x-0 bottom-0 bg-linear-to-t from-45% from-black/85 to-black/0 px-3 pt-14 pb-2.5 sm:px-5 sm:pb-4 lg:pt-24",
								dimClass(LATEST.service),
							)}
						>
							<motion.p
								style={{ "--shown": scoreShown, "--rise": "12px" } as FadeStyle}
								className="companion-fade flex items-baseline gap-2 font-sans font-semibold text-foreground tabular-nums"
							>
								{score == null ? null : (
									<span
										role="img"
										aria-label={`Rated ${formatLogRatingDisplay(score)} out of 10`}
										className="text-3xl tracking-tight sm:text-5xl lg:text-6xl"
									>
										{formatLogRatingDisplay(score)}
									</span>
								)}
								<span className="font-medium text-sm sm:text-xl">
									{COMPANION_EXAMPLE.episode}
								</span>
							</motion.p>
						</div>
					</motion.div>
					<motion.ul
						style={{ "--shown": shown, "--rise": "24px" } as FadeStyle}
						className="companion-fade grid aspect-2/3 h-full grid-cols-2 grid-rows-2 gap-2 sm:gap-3"
					>
						{EARLIER.map((item) => (
							<li key={item.service} className={dimClass(item.service)}>
								<LandingCover
									item={{ kind: "tmdb", ...item }}
									sizes="(min-width: 1024px) 15rem, 23vw"
									className="aspect-auto h-full"
								/>
							</li>
						))}
					</motion.ul>
				</div>
			}
		>
			<ul
				aria-label={COMPANION_DIARY.servicesLabel}
				className="mt-4 flex flex-wrap items-center gap-x-4 max-lg:justify-center sm:gap-x-6 lg:mt-12 lg:gap-x-8"
			>
				{COMPANION_SERVICES.map((item) => (
					<li
						key={item.service}
						onPointerEnter={() => setService(item.service)}
						onPointerLeave={() => setService(null)}
						className={cn("py-2", dimClass(item.service))}
					>
						<Image
							src={item.logoSrc}
							alt={item.service}
							width={item.logoSize[0]}
							height={item.logoSize[1]}
							sizes="120px"
							style={{ "--logo": `${item.logoHeight}px` } as CSSProperties}
							// The files are dark; the page's text is white.
							className="h-[calc(var(--logo)*0.72)] w-auto brightness-0 invert lg:h-(--logo)"
						/>
					</li>
				))}
			</ul>
		</CompanionScene>
	);
}
