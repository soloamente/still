"use client";

import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import { useState } from "react";

import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";

import { LANDING_PROFILE, type LandingProfileTabId } from "./landing-content";
import { LandingCover } from "./landing-cover";
import {
	LANDING_HEADING_CLASS,
	LANDING_PANEL_CLASS,
	LANDING_WIDTH_CLASS,
} from "./landing-section";
import { LandingWidePicture } from "./landing-wide-picture";

const TABS = LANDING_PROFILE.tabs;
/** Phones show three covers; the remaining two join from `sm`. */
const PHONE_SHELF_COUNT = 3;

/** "One profile, every interest": Mara's made-up profile. */
export function LandingProfileDemo() {
	const [activeTab, setActiveTab] = useState<LandingProfileTabId>(TABS[0].id);

	return (
		<section
			aria-labelledby="landing-profile-heading"
			className={cn(
				LANDING_PANEL_CLASS,
				"transition-[background-color] duration-500 motion-reduce:transition-none",
			)}
			style={{
				backgroundColor: LANDING_PROFILE.scenes[activeTab].tone,
			}}
		>
			<ProfilePictures activeTab={activeTab} />
			<div className="px-4 pt-24 text-center sm:pt-28">
				<h2 id="landing-profile-heading" className={LANDING_HEADING_CLASS}>
					{LANDING_PROFILE.heading.map((line) => (
						<span key={line} className="block">
							{line}
						</span>
					))}
				</h2>
			</div>
			<MaraProfile activeTab={activeTab} onTabChange={setActiveTab} />
		</section>
	);
}

function MaraProfile({
	activeTab,
	onTabChange,
}: {
	activeTab: LandingProfileTabId;
	onTabChange: (tab: LandingProfileTabId) => void;
}) {
	const activeLabel = TABS.find((tab) => tab.id === activeTab)?.label ?? "";
	return (
		<figure
			aria-label={`Example profile of ${LANDING_PROFILE.person.name}, showing ${activeLabel}`}
			className="m-0"
		>
			<ProfileIdentity />
			<div className="mt-7 flex justify-center px-4">
				<SegmentedPillToolbar
					layoutId="landing-profile-interest"
					aria-label={LANDING_PROFILE.tabsLabel}
					value={activeTab}
					onChange={onTabChange}
					options={TABS}
					className="flex-nowrap bg-card"
					indicatorClassName="bg-background"
					optionClassName="max-sm:px-2.5"
				/>
			</div>
			<ul
				className={cn(
					LANDING_WIDTH_CLASS,
					"mt-8 grid grid-cols-3 gap-2 px-4 pb-6 sm:mt-10 sm:grid-cols-5 sm:gap-4 sm:px-10 sm:pb-12",
				)}
			>
				{LANDING_PROFILE.shelves[activeTab].map((item, index) => (
					<li
						key={item.title}
						className={cn(index >= PHONE_SHELF_COUNT && "hidden sm:block")}
					>
						<LandingCover item={item} sizes="(min-width: 640px) 19vw, 32vw" />
					</li>
				))}
			</ul>
		</figure>
	);
}

/** Every picture is stacked, so changing interest is a short crossfade. */
function ProfilePictures({ activeTab }: { activeTab: LandingProfileTabId }) {
	return (
		<div
			aria-hidden
			className="absolute inset-x-0 top-0 -z-10 h-[34rem] sm:h-[min(48vw,56rem)]"
		>
			{TABS.map((tab) => {
				const scene = LANDING_PROFILE.scenes[tab.id];
				return (
					<div
						key={tab.id}
						className={cn(
							"absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none",
							tab.id === activeTab ? "opacity-100" : "opacity-0",
						)}
					>
						<LandingWidePicture
							src={scene.picture}
							wideSrc={scene.widePicture}
							sizes="(max-width: 639px) 320vw, 130vw"
							className="object-cover"
						/>
						<div className="absolute inset-0 bg-black/60" />
						<div
							className="absolute inset-0"
							style={{
								backgroundImage: `linear-gradient(to top, ${scene.tone} 30%, color-mix(in srgb, ${scene.tone} 70%, transparent) 60%, transparent)`,
							}}
						/>
					</div>
				);
			})}
		</div>
	);
}

/** Portrait, name and counts, above the tabs that change the shelf. */
function ProfileIdentity() {
	const { person } = LANDING_PROFILE;
	return (
		<div className="mt-10 flex flex-col items-center px-4 text-center sm:mt-12">
			<div className="relative size-28 overflow-hidden rounded-full bg-card sm:size-36">
				<Image
					src={person.portrait}
					alt=""
					fill
					sizes="144px"
					className="object-cover"
				/>
			</div>
			<p className="mt-4 font-sans font-semibold text-3xl text-foreground tracking-tight sm:text-5xl">
				{person.name}
			</p>
			<p className="mt-1 font-sans text-base text-foreground/80 sm:text-xl">
				{person.bio}
			</p>
			<ul className="mt-4 flex flex-wrap justify-center gap-x-3 gap-y-1 font-sans text-sm sm:gap-x-6 sm:text-lg">
				{person.stats.map((stat) => (
					<li key={stat.label} className="text-foreground/80">
						<span className="font-semibold text-foreground tabular-nums">
							{stat.value}
						</span>{" "}
						{stat.label}
					</li>
				))}
			</ul>
		</div>
	);
}
