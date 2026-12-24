import { cn } from "@still/ui/lib/utils";
import { connection } from "next/server";
import { type CSSProperties, Suspense } from "react";

import "@/app/_marketing/landing-canvas.css";
import { LANDING_SKIP_HREF } from "@/app/_marketing/landing-content";
import { LandingFooter } from "@/app/_marketing/landing-footer";
import { LANDING_SKIP_LINK_CLASS } from "@/app/_marketing/landing-mobbin-hero";
import { LandingNav } from "@/app/_marketing/landing-nav";
import {
	LANDING_HEADING_CLASS,
	LANDING_WIDTH_CLASS,
} from "@/app/_marketing/landing-section";
import { fetchRoadmap } from "@/lib/fetch-roadmap";

import "./roadmap.css";
import { RoadmapBoard } from "./roadmap-board";
import { RoadmapError } from "./roadmap-states";

const FOOTER_COLOR = "#232323";

/** The public roadmap, on the landing page's surfaces. */
export function RoadmapPage() {
	return (
		<div
			className="landing-canvas min-h-dvh"
			style={{ "--landing-end": FOOTER_COLOR } as CSSProperties}
		>
			<a href={LANDING_SKIP_HREF} className={LANDING_SKIP_LINK_CLASS}>
				Skip to content
			</a>
			<LandingNav />
			<main
				id="main-content"
				className="px-4 pt-32 pb-0! font-sans sm:px-10 sm:pt-44"
			>
				<div className={LANDING_WIDTH_CLASS}>
					<h1
						className={cn(
							LANDING_HEADING_CLASS,
							"sm:text-[clamp(3rem,4.2vw,5rem)]",
						)}
					>
						What we're making next
					</h1>
					<p className="mt-5 max-w-[48ch] text-pretty text-foreground/80 text-lg sm:text-xl">
						Vote for the features you want most. Dates are rough, and plans can
						change.
					</p>
					<Suspense fallback={<RoadmapSkeleton />}>
						<RoadmapContent />
					</Suspense>
				</div>
			</main>
			<LandingFooter />
		</div>
	);
}

async function RoadmapContent() {
	await connection();
	const roadmap = await fetchRoadmap();
	if (!roadmap) return <RoadmapError />;
	return (
		<>
			<p className="mt-3 min-h-6 text-base text-foreground/65">
				{roadmap.updatedAt ? (
					<>
						Last updated{" "}
						<time dateTime={roadmap.updatedAt}>
							{new Intl.DateTimeFormat("en-US", {
								dateStyle: "long",
								timeZone: "UTC",
							}).format(new Date(roadmap.updatedAt))}
						</time>
					</>
				) : null}
			</p>
			<div className="pt-10 sm:pt-14">
				<RoadmapBoard items={roadmap.items} now={new Date().toISOString()} />
			</div>
		</>
	);
}

/** The shape of the Plan view, so nothing jumps when it arrives. */
function RoadmapSkeleton() {
	return (
		<div role="status" aria-label="Loading the roadmap" className="mt-9">
			<div className="mt-10 mb-10 h-12 rounded-full bg-background sm:mt-14 sm:mb-14 sm:w-[27rem]" />
			{["first", "second"].map((id) => (
				<div
					key={id}
					className="mb-12 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] lg:gap-10"
				>
					<div className="h-9 w-40 rounded-xl bg-background lg:mt-5" />
					<div className="grid gap-8 rounded-[2rem] bg-background p-6 sm:rounded-[2.25rem] sm:p-8">
						{["a", "b"].map((row) => (
							<div key={row} className="grid gap-3">
								<div className="h-5 w-1/3 rounded-lg bg-foreground/10" />
								<div className="h-4 w-2/3 rounded-lg bg-foreground/6" />
							</div>
						))}
					</div>
				</div>
			))}
		</div>
	);
}
