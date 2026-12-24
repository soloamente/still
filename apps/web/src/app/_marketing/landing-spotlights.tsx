import { cn } from "@still/ui/lib/utils";
import Image from "next/image";

import { LANDING_TASTE } from "./landing-content";
import { LandingCover } from "./landing-cover";
import {
	LANDING_BODY_CLASS,
	LANDING_HEADING_CLASS,
	LANDING_PANEL_CLASS,
	LANDING_WIDTH_CLASS,
} from "./landing-section";

/** Two people, how close they are, and the titles that make it so. */
export function LandingTaste() {
	const [first, second] = LANDING_TASTE.people;
	return (
		<section
			aria-labelledby="landing-taste-heading"
			className={cn(LANDING_PANEL_CLASS, "bg-background pb-10 sm:pb-16")}
		>
			<div
				className={cn(
					LANDING_WIDTH_CLASS,
					"flex flex-col items-center px-4 pt-20 sm:px-10 sm:pt-28",
				)}
			>
				<h2
					id="landing-taste-heading"
					className={cn(LANDING_HEADING_CLASS, "max-w-[14ch] text-center")}
				>
					{LANDING_TASTE.heading}
				</h2>
				<p className={cn(LANDING_BODY_CLASS, "text-center")}>
					{LANDING_TASTE.body}
				</p>
				<figure
					aria-label={`Example: ${first.name} and ${second.name}, ${LANDING_TASTE.matchPercent}% ${LANDING_TASTE.compareLabel}`}
					className="m-0 mt-10 w-full max-w-5xl sm:mt-12"
				>
					<div className="flex justify-center">
						<Portrait person={first} className="z-10" />
						<Portrait person={second} className="-ml-6 sm:-ml-10" />
					</div>
					<p className="mt-6 text-center font-sans text-foreground">
						<span className="block font-semibold text-3xl tabular-nums leading-none tracking-tight sm:text-5xl">
							{LANDING_TASTE.matchPercent}% {LANDING_TASTE.compareLabel}
						</span>
						<span className="mt-3 block text-base text-foreground/70 sm:text-xl">
							{first.name} and {second.name}
						</span>
					</p>
					<p className="mt-12 text-center font-medium font-sans text-base text-foreground sm:mt-14 sm:text-lg">
						{LANDING_TASTE.sharedLabel}
					</p>
					<ul className="mt-4 grid grid-cols-3 gap-2 sm:mt-5 sm:grid-cols-5 sm:gap-4">
						{LANDING_TASTE.shared.map((item, index) => (
							<li
								key={item.title}
								className={cn(index > 2 && "hidden sm:block")}
							>
								<LandingCover
									item={item}
									sizes="(min-width: 640px) 12rem, 32vw"
								/>
							</li>
						))}
					</ul>
				</figure>
			</div>
		</section>
	);
}

function Portrait({
	person,
	className,
}: {
	person: (typeof LANDING_TASTE.people)[number];
	className?: string;
}) {
	return (
		<div
			className={cn(
				"relative size-32 overflow-hidden rounded-full bg-card sm:size-52",
				className,
			)}
		>
			<Image
				src={person.portrait}
				alt=""
				fill
				sizes="208px"
				className="object-cover"
			/>
		</div>
	);
}
