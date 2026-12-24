import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import type { ReactNode } from "react";

import { LANDING_TASTE } from "@/app/_marketing/landing-content";
import { LandingCover } from "@/app/_marketing/landing-cover";
import {
	LANDING_BODY_CLASS,
	LANDING_HEADING_CLASS,
} from "@/app/_marketing/landing-section";
import { ACTIVITY_SIGNATURE_LEVEL_CLASS } from "@/lib/activity-signature";

import { PricingCheckIcon } from "./pricing-check-icon";
import { PricingProfileTry } from "./pricing-profile-try";
import {
	CHALLENGE_EXAMPLE,
	HEATMAP_EXAMPLE,
	YEAR_EXAMPLE,
} from "./pricing-showcase-content";
import { PricingThemeTry } from "./pricing-theme-try";

/** The paid features, shown with the app's own pieces. */
export function PricingShowcase({ thisYear }: { thisYear: number }) {
	return (
		<section
			aria-labelledby="pricing-showcase-heading"
			className="pt-24 sm:pt-40"
		>
			<h2
				id="pricing-showcase-heading"
				className={cn(LANDING_HEADING_CLASS, "text-center")}
			>
				What paying gets you
			</h2>
			<p className={cn(LANDING_BODY_CLASS, "mx-auto text-center")}>
				Press the themes and colors to try them. The people and their numbers
				are examples.
			</p>
			<div className="mt-10 grid gap-3 sm:mt-14 lg:grid-cols-2 lg:gap-4">
				<Tile
					plan="Immersed"
					title="Give your profile a color"
					body="Use any color you like, and a GIF as your portrait or banner."
				>
					<PricingProfileTry />
				</Tile>
				<Tile
					plan="Immersed"
					title="Two more themes"
					body="Cozy and Dreamy join the four that everyone has."
				>
					<PricingThemeTry />
				</Tile>
				<Tile
					plan="Immersed"
					title="See how close your tastes are"
					body="Compare with anyone, challenge them and share the result."
				>
					<TasteMatch />
				</Tile>
				<Tile
					plan="Attuned"
					title="Go back to any year"
					body="This year is free for everyone. Attuned opens the ones before it."
				>
					<YearReview year={thisYear - 1} />
				</Tile>
				<Tile
					plan="Attuned"
					title="Every day in your diary"
					body="The heatmap sits on your profile and fills in as you log."
				>
					<Heatmap />
				</Tile>
				<Tile
					plan="Immersed"
					title="Finish a set, earn its badge"
					body="Challenges count what's already in your diary."
				>
					<Challenge />
				</Tile>
			</div>
		</section>
	);
}

function Tile({
	plan,
	title,
	body,
	children,
}: {
	plan: string;
	title: string;
	body: string;
	children: ReactNode;
}) {
	return (
		<article className="flex min-w-0 flex-col rounded-[2rem] bg-background p-5 sm:rounded-[2.25rem] sm:p-8">
			<h3 className="text-balance text-center font-semibold text-2xl leading-tight tracking-tight sm:text-3xl">
				{title}
			</h3>
			<p className="mx-auto mt-2 max-w-[44ch] text-balance text-center text-base text-foreground/75 sm:text-lg">
				{body}
			</p>
			<p className="mt-1 text-center font-medium text-base sm:text-lg">
				From {plan}
			</p>
			<div className="my-auto pt-7">{children}</div>
		</article>
	);
}

function TasteMatch() {
	const { people, matchPercent, compareLabel, shared, sharedLabel } =
		LANDING_TASTE;
	return (
		<div className="text-center">
			<div className="flex justify-center">
				{people.map((person, index) => (
					<span
						key={person.name}
						className={cn(
							"relative size-28 overflow-hidden rounded-full bg-card sm:size-36",
							index === 0 ? "z-10" : "-ml-6",
						)}
					>
						<Image
							src={person.portrait}
							alt=""
							fill
							sizes="144px"
							className="object-cover"
						/>
					</span>
				))}
			</div>
			<p className="mt-5 font-semibold text-3xl tabular-nums tracking-tight sm:text-4xl">
				{matchPercent}% {compareLabel}
			</p>
			<p className="mt-1 text-base text-foreground/75">
				{people[0].name} and {people[1].name}
			</p>
			<p className="mt-7 font-medium text-base">{sharedLabel}</p>
			<ul className="mt-3 grid grid-cols-5 gap-2 sm:gap-3">
				{shared.map((item) => (
					<li key={item.title}>
						<LandingCover item={item} sizes="(min-width: 1024px) 8rem, 17vw" />
					</li>
				))}
			</ul>
		</div>
	);
}

function YearReview({ year }: { year: number }) {
	return (
		<div>
			<p className="font-semibold text-7xl tabular-nums leading-none tracking-[-0.05em] sm:text-8xl">
				{year}
			</p>
			<dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5">
				{YEAR_EXAMPLE.stats.map((stat) => (
					<div key={stat.label}>
						<dt className="text-base text-foreground/75">{stat.label}</dt>
						<dd className="font-semibold text-2xl tabular-nums tracking-tight sm:text-3xl">
							{stat.value}
						</dd>
					</div>
				))}
			</dl>
			<p className="mt-7 font-medium text-base">Top picks</p>
			<ul className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
				{YEAR_EXAMPLE.picks.map((item) => (
					<li key={item.title}>
						<LandingCover item={item} sizes="(min-width: 1024px) 12rem, 28vw" />
					</li>
				))}
			</ul>
		</div>
	);
}

function Heatmap() {
	return (
		<div
			role="img"
			aria-label="Example: a diary heatmap covering 30 weeks, busiest on weekends"
			className="flex justify-end gap-1 overflow-hidden rounded-3xl bg-card p-4 sm:p-6"
		>
			{HEATMAP_EXAMPLE.map(({ week, days }) => (
				<div
					key={week}
					className={cn(
						"flex min-w-0 flex-1 flex-col gap-1",
						// Phones keep the latest weeks, so the squares stay readable.
						week < 12 && "max-sm:hidden",
					)}
				>
					{days.map(({ day, level }) => (
						<span
							key={day}
							className={cn(
								"aspect-square rounded-[3px]",
								level === 0
									? "bg-foreground/8"
									: ACTIVITY_SIGNATURE_LEVEL_CLASS[level],
							)}
						/>
					))}
				</div>
			))}
		</div>
	);
}

function Challenge() {
	const { title, items, seen } = CHALLENGE_EXAMPLE;
	return (
		<div>
			<div className="flex items-baseline justify-between gap-4">
				<p className="font-semibold text-xl tracking-tight">{title}</p>
				<p className="text-base text-foreground/75 tabular-nums">
					{seen} of {items.length} watched
				</p>
			</div>
			<ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6 sm:gap-3">
				{items.map((item, index) => {
					const isSeen = index < seen;
					return (
						<li key={item.title} className="relative">
							<LandingCover
								item={item}
								sizes="(min-width: 1024px) 7rem, 28vw"
								className={cn(!isSeen && "opacity-35")}
							/>
							{isSeen ? (
								<span className="absolute right-1.5 bottom-1.5 grid size-6 place-items-center rounded-full bg-white text-[#1c1c1c]">
									<PricingCheckIcon className="size-3.5" />
								</span>
							) : null}
							<span className="sr-only">
								{isSeen ? "Watched" : "Not watched yet"}
							</span>
						</li>
					);
				})}
			</ul>
		</div>
	);
}
