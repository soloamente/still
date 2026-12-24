import IconDiscordBrand from "@still/ui/icons/discord-brand";
import { type MotionValue, motion } from "motion/react";
import Image from "next/image";
import type { ReactNode, RefObject } from "react";

import { COMPANION_EXAMPLE, COMPANION_STATUS } from "@/lib/companion-page-copy";

import { CompanionScene } from "./companion-scene";
import type { FadeStyle } from "./companion-story";

const { person, discord } = COMPANION_STATUS;

/** The lines the extension sends to Discord for an episode. */
export function DiscordScene({
	slotRef,
	shown,
}: {
	/** Where the moving picture lands. */
	slotRef: RefObject<HTMLDivElement | null>;
	shown: MotionValue<number>;
}) {
	return (
		<CompanionScene
			id="companion-discord-heading"
			heading={discord.heading}
			body={discord.body}
			shown={shown}
			className="z-10"
			visual={
				<StatusCard
					slotRef={slotRef}
					shown={shown}
					name={person.name}
					mark={
						<IconDiscordBrand size={28} className="text-muted-foreground" />
					}
				>
					<p
						aria-hidden
						className="mt-auto rounded-full bg-foreground/10 py-2.5 text-center font-medium text-foreground text-sm sm:py-3 sm:text-base"
					>
						{discord.buttonLabel}
					</p>
				</StatusCard>
			}
		/>
	);
}

function StatusCard({
	slotRef,
	shown,
	name,
	mark,
	children,
}: {
	slotRef: RefObject<HTMLDivElement | null>;
	shown: MotionValue<number>;
	name: string;
	mark: ReactNode;
	children: ReactNode;
}) {
	const { title, episode, episodeName, picture } = COMPANION_EXAMPLE;
	return (
		<motion.div
			style={{ "--shown": shown } as FadeStyle}
			className="companion-fade w-full max-w-[52rem] rounded-[2rem] bg-background p-4 text-left font-sans max-lg:mb-[8svh] sm:rounded-[2.5rem] sm:p-7 min-[120rem]:max-w-[64rem]"
		>
			<div className="flex items-center gap-3 sm:gap-4">
				<div className="relative size-11 shrink-0 overflow-hidden rounded-full sm:size-14">
					<Image
						src={person.portrait}
						alt=""
						fill
						sizes="56px"
						className="object-cover"
					/>
				</div>
				<p className="flex-1 font-semibold text-foreground text-xl tracking-tight sm:text-2xl">
					{name}
				</p>
				{mark}
			</div>
			<div className="mt-4 flex gap-4 sm:mt-6 sm:gap-6">
				<div
					ref={slotRef}
					className="relative size-36 shrink-0 overflow-hidden rounded-2xl sm:size-56 xl:size-80 min-[120rem]:size-[26rem]"
				>
					<Image
						src={picture}
						alt=""
						fill
						sizes="(min-width: 640px) 60rem, 24rem"
						className="companion-still-picture object-cover object-[50%_70%]"
					/>
				</div>
				<div className="flex min-w-0 flex-1 flex-col">
					<p className="text-foreground/75 text-sm sm:text-base">
						{COMPANION_STATUS.watching}
					</p>
					<p className="mt-1 text-balance font-semibold text-foreground text-xl leading-tight tracking-tight sm:text-3xl xl:text-5xl">
						{title}
					</p>
					<p className="mt-1 text-foreground/75 text-sm sm:text-lg">
						{episode} - {episodeName}
					</p>
					{children}
				</div>
			</div>
		</motion.div>
	);
}
