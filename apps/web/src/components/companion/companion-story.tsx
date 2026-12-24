"use client";

import {
	type MotionValue,
	motion,
	useMotionValue,
	useMotionValueEvent,
	useScroll,
	useTransform,
} from "motion/react";
import { type CSSProperties, useEffect, useRef, useState } from "react";

import { LandingWidePicture } from "@/app/_marketing/landing-wide-picture";
import { COMPANION_EXAMPLE, COMPANION_STATUS } from "@/lib/companion-page-copy";
import {
	STORY_MOMENTS,
	type StoryBox,
	type StoryLayout,
	type StoryMoment,
	storyBoxAt,
	storyPictureStyle,
	storyShare,
} from "@/lib/companion-story-frame";

import { CompanionDiaryScene } from "./companion-diary-scene";
import { DiscordScene } from "./companion-discord-scene";
import { CompanionHero } from "./companion-hero";
import { CompanionProfileScene } from "./companion-profile-scene";

import "./companion-story.css";

/** A profile page takes the colour of what is on it. */
const PAGE_TONE = COMPANION_STATUS.profile.pageTone;

/** Read by `.companion-fade`, which only applies in the pinned version. */
export type FadeStyle = CSSProperties & { "--shown": MotionValue<number> };

/** Follows one episode from the player to the diary to the people who see it. */
export function CompanionStory() {
	const storyRef = useRef<HTMLDivElement>(null);
	const stageRef = useRef<HTMLDivElement>(null);
	const diaryRef = useRef<HTMLDivElement>(null);
	const statusRef = useRef<HTMLDivElement>(null);
	const bannerRef = useRef<HTMLDivElement>(null);
	const { scrollYProgress } = useScroll({
		target: storyRef,
		offset: ["start start", "end end"],
	});
	const layout = useStoryLayout({
		stageRef,
		diaryRef,
		statusRef,
		bannerRef,
	});
	const [score, setScore] = useState<number | null>(null);
	const [isHeroActive, setIsHeroActive] = useState(true);

	useMotionValueEvent(scrollYProgress, "change", (progress) =>
		setIsHeroActive(progress < STORY_MOMENTS.heroOut[1]),
	);

	const picture = useTransform(() => {
		const size = layout.get();
		const progress = scrollYProgress.get();
		return size ? storyPictureStyle(storyBoxAt(progress, size), size) : null;
	});
	const transform = useTransform(() => picture.get()?.transform ?? "none");
	const clipPath = useTransform(() => picture.get()?.clipPath ?? "none");
	const shade = useTransform(
		() => 1 - storyShare(scrollYProgress.get(), "toDiary"),
	);
	const useShown = (enter: StoryMoment | null, leave: StoryMoment | null) =>
		useTransform(() => {
			const progress = scrollYProgress.get();
			const entered = enter ? storyShare(progress, enter) : 1;
			return entered * (leave ? 1 - storyShare(progress, leave) : 1);
		});
	const hero = useShown(null, "heroOut");
	const diary = useShown("diaryIn", "diaryOut");
	const poster = useShown("posterIn", "posterOut");
	const discord = useShown("discordIn", "discordOut");
	const profile = useShown("profileIn", null);
	const pageTone = useTransform(() =>
		storyShare(scrollYProgress.get(), "toBanner"),
	);
	const scoreShown = useShown("scoreIn", "posterOut");

	// A button can take focus after it has faded out, so bring it back in view.
	const showHero = () => {
		if (!isHeroActive) storyRef.current?.scrollIntoView();
	};

	return (
		<div ref={storyRef} className="companion-story">
			<div ref={stageRef} className="companion-stage">
				<motion.section
					aria-labelledby="companion-hero-heading"
					data-active={isHeroActive ? "" : undefined}
					onFocus={showHero}
					style={{ "--shown": hero, "--rise": "-40px" } as FadeStyle}
					className="companion-scene companion-fade isolate z-30 min-h-[46rem] overflow-clip"
				>
					<div
						aria-hidden
						className="companion-still-picture absolute inset-0 -z-10"
					>
						<StoryPicture />
						<HeroShade />
					</div>
					<CompanionHero onRate={setScore} />
				</motion.section>
				<CompanionDiaryScene
					slotRef={diaryRef}
					score={score}
					shown={diary}
					posterShown={poster}
					scoreShown={scoreShown}
				/>
				<motion.div
					aria-hidden
					style={{ opacity: pageTone, backgroundColor: PAGE_TONE }}
					className="companion-moving-picture absolute inset-0 rounded-b-[2rem] sm:rounded-b-[3rem]"
				/>
				<DiscordScene slotRef={statusRef} shown={discord} />
				<CompanionProfileScene slotRef={bannerRef} shown={profile} />
				<motion.div
					aria-hidden
					style={{ transform, clipPath, transformOrigin: "0 0" }}
					className="companion-moving-picture pointer-events-none absolute inset-0 z-20 will-change-transform"
				>
					<StoryPicture />
					<motion.div style={{ opacity: shade }}>
						<HeroShade />
					</motion.div>
				</motion.div>
			</div>
		</div>
	);
}

function StoryPicture() {
	return (
		<LandingWidePicture
			src={COMPANION_EXAMPLE.picture}
			wideSrc={COMPANION_EXAMPLE.widePicture}
			sizes="(max-width: 639px) 340vw, 130vw"
			className="object-cover"
		/>
	);
}

function HeroShade() {
	return (
		<div className="absolute inset-0 bg-linear-to-b from-black/65 via-45% via-black/30 to-black/70" />
	);
}

type BoxRef = React.RefObject<HTMLDivElement | null>;

/** Measures where the picture has to land, again whenever the screen changes. */
function useStoryLayout({
	stageRef,
	diaryRef,
	statusRef,
	bannerRef,
}: {
	stageRef: BoxRef;
	diaryRef: BoxRef;
	statusRef: BoxRef;
	bannerRef: BoxRef;
}): MotionValue<StoryLayout | null> {
	const layout = useMotionValue<StoryLayout | null>(null);
	useEffect(() => {
		const stage = stageRef.current;
		const diary = diaryRef.current;
		const status = statusRef.current;
		const banner = bannerRef.current;
		if (!stage || !diary || !status || !banner) return;
		const measure = () => {
			const origin = stage.getBoundingClientRect();
			const boxOf = (element: HTMLElement): StoryBox => {
				const rect = element.getBoundingClientRect();
				return {
					x: rect.left - origin.left,
					y: rect.top - origin.top,
					width: rect.width,
					height: rect.height,
					radius:
						Number.parseFloat(getComputedStyle(element).borderRadius) || 0,
				};
			};
			layout.set({
				width: origin.width,
				height: origin.height,
				diary: boxOf(diary),
				status: boxOf(status),
				banner: boxOf(banner),
			});
		};
		const observer = new ResizeObserver(measure);
		for (const element of [stage, diary, status, banner])
			observer.observe(element);
		// Web fonts move the slots without resizing them.
		document.fonts?.ready.then(measure);
		return () => observer.disconnect();
	}, [bannerRef, diaryRef, layout, stageRef, statusRef]);
	return layout;
}
