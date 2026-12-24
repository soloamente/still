"use client";

import { cn } from "@still/ui/lib/utils";
import { useState } from "react";

import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";

import { LANDING_LOG, type LandingLogExample } from "./landing-content";
import { LandingCover } from "./landing-cover";
import { LandingRating } from "./landing-rating";
import {
	LANDING_BODY_CLASS,
	LANDING_HEADING_CLASS,
	LANDING_PANEL_CLASS,
	LANDING_WIDTH_CLASS,
} from "./landing-section";
import { LandingSignUpLink } from "./landing-sign-up-link";
import { LandingWidePicture } from "./landing-wide-picture";

const EXAMPLES: readonly LandingLogExample[] = LANDING_LOG.examples;
const FIRST = LANDING_LOG.examples[0];

/**
 * The app's logging controls over a full picture, one example per interest.
 * They work, and nothing is stored: saving is sign-up.
 */
export function LandingLogTry() {
	const [activeId, setActiveId] = useState<string>(FIRST.id);
	const active = EXAMPLES.find((example) => example.id === activeId) ?? FIRST;

	return (
		<section
			aria-labelledby="landing-log-heading"
			className={cn(LANDING_PANEL_CLASS, "bg-background")}
		>
			<LogPictures activeId={active.id} />
			<div
				className={cn(
					LANDING_WIDTH_CLASS,
					"relative grid grid-cols-1 gap-8 px-4 pt-[52vw] pb-4 sm:px-10 sm:pb-10 lg:min-h-[min(100svh,64rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,38rem)] lg:items-end lg:gap-16 lg:pt-40 lg:pb-16",
				)}
			>
				<div className="px-2 sm:px-0">
					<h2 id="landing-log-heading" className={LANDING_HEADING_CLASS}>
						{LANDING_LOG.heading}
					</h2>
					<p className={LANDING_BODY_CLASS}>{LANDING_LOG.body}</p>
					<SegmentedPillToolbar
						layoutId="landing-log-interest"
						aria-label={LANDING_LOG.tabsLabel}
						value={active.id}
						onChange={setActiveId}
						options={EXAMPLES}
						className="mt-7 w-fit flex-nowrap bg-card"
						indicatorClassName="bg-background"
						optionClassName="max-sm:px-2.5"
					/>
				</div>
				<LogCard key={active.id} example={active} />
			</div>
		</section>
	);
}

/** Every picture is stacked, so changing interest is a short crossfade. */
function LogPictures({ activeId }: { activeId: string }) {
	return (
		<div
			aria-hidden
			className="absolute inset-x-0 top-0 -z-10 h-[72vw] lg:h-full"
		>
			{EXAMPLES.map((example) => (
				<LandingWidePicture
					key={example.id}
					src={example.picture}
					wideSrc={example.widePicture}
					className={cn(
						"object-cover transition-opacity duration-300 motion-reduce:transition-none",
						example.id === activeId ? "opacity-100" : "opacity-0",
					)}
				/>
			))}
			<div className="absolute inset-0 bg-linear-to-t from-background via-50% via-background/0 to-background/0 lg:from-black/80 lg:via-70% lg:via-black/10" />
			<div className="absolute inset-0 hidden bg-linear-to-r from-black/65 to-60% to-black/0 lg:block" />
		</div>
	);
}

function LogCard({ example }: { example: LandingLogExample }) {
	const [choice, setChoice] = useState(example.start);

	return (
		<fieldset className="m-0 flex min-w-0 flex-col gap-6 rounded-[2rem] border-0 bg-card p-5 sm:p-7">
			<legend className="sr-only">{`Try logging ${example.title}`}</legend>
			<div className="flex items-center gap-4 sm:gap-5">
				<LandingCover
					item={example.item}
					isDecorative
					sizes="112px"
					className="w-20 shrink-0 sm:w-28"
				/>
				<div className="min-w-0">
					<h3 className="text-balance font-sans font-semibold text-2xl text-foreground tracking-tight sm:text-4xl">
						{example.title}
					</h3>
					<p className="mt-1 font-sans text-base text-foreground/70">
						{example.facts}
					</p>
				</div>
			</div>
			<SegmentedPillToolbar
				layoutId={`landing-log-${example.id}`}
				aria-label={example.question}
				value={choice}
				onChange={setChoice}
				options={example.options}
				optionClassName="max-[22rem]:px-2.5"
				className="w-fit flex-nowrap"
			/>
			<div className="flex min-h-24 flex-col justify-center">
				{choice === "playing" ? (
					<p className="font-sans text-base text-foreground/70">
						{LANDING_LOG.unscored}
					</p>
				) : (
					<LandingRating start={example.rating} />
				)}
			</div>
			<LandingSignUpLink label={LANDING_LOG.save} className="w-full" />
		</fieldset>
	);
}
