import { ChevronDownGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronDownGlyph18";
import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import type { ReactNode } from "react";

import { LANDING_CLOSING, LANDING_FAQ } from "./landing-content";
import {
	LANDING_FOCUS_CLASS,
	LANDING_HEADING_CLASS,
	LANDING_WIDTH_CLASS,
} from "./landing-section";
import {
	LandingLookAroundLink,
	LandingSignUpLink,
} from "./landing-sign-up-link";

/** Questions on one side, large enough to read as part of the page. */
export function LandingFaq({
	heading = LANDING_FAQ.heading,
	items = LANDING_FAQ.items,
}: {
	heading?: string;
	items?: readonly { id: string; question: string; answer: ReactNode }[];
}) {
	return (
		<section
			aria-labelledby="landing-faq-heading"
			className="px-4 py-24 sm:px-10 sm:py-40"
		>
			<div
				className={cn(
					LANDING_WIDTH_CLASS,
					"grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16",
				)}
			>
				<h2 id="landing-faq-heading" className={LANDING_HEADING_CLASS}>
					{heading}
				</h2>
				<div className="flex flex-col">
					{items.map((item) => (
						<details key={item.id} className="group">
							<summary
								className={cn(
									"flex min-h-14 cursor-pointer select-none list-none items-center justify-between gap-4 rounded-lg py-4 font-medium font-sans text-foreground text-xl sm:py-5 sm:text-3xl sm:tracking-tight [&::-webkit-details-marker]:hidden",
									LANDING_FOCUS_CLASS,
								)}
							>
								{item.question}
								<ChevronDownGlyph18
									aria-hidden
									className="size-5 shrink-0 text-foreground/65 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
								/>
							</summary>
							<p className="max-w-[56ch] text-pretty pb-6 font-sans text-base text-foreground/75 sm:text-xl">
								{item.answer}
							</p>
						</details>
					))}
				</div>
			</div>
		</section>
	);
}

/** The last picture. It melts into the footer, which has the same colour. */
export function LandingClosing({
	headingLines = LANDING_CLOSING.headingLines,
	picture = LANDING_CLOSING.picture,
	isTopShaded = false,
	pictureClassName = "object-[78%_center] sm:object-center",
	children,
}: {
	headingLines?: readonly string[];
	picture?: string;
	/** Darkens a bright sky, so the heading stays readable. */
	isTopShaded?: boolean;
	/** Which part stays in view when the picture is cropped. */
	pictureClassName?: string;
	/** Buttons, when they are not the landing page's own two. */
	children?: ReactNode;
}) {
	return (
		<section
			aria-labelledby="landing-closing-heading"
			className="relative isolate flex min-h-[36rem] flex-col items-center overflow-clip rounded-t-[2rem] bg-(--landing-end) px-4 pt-20 text-center sm:min-h-[min(100svh,60vw)] sm:rounded-t-[3rem] sm:pt-32"
		>
			<div aria-hidden className="absolute inset-0 -z-10">
				<Image
					src={picture}
					alt=""
					fill
					// The optimizer stops at 1280px, half the width of a large screen.
					unoptimized
					className={cn("object-cover", pictureClassName)}
				/>
				{isTopShaded ? (
					<div className="absolute inset-x-0 top-0 h-2/3 bg-linear-to-b from-black/90 via-50% via-black/80 to-transparent sm:from-black/60 sm:via-black/35" />
				) : null}
				<div className="absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-t from-(--landing-end) to-transparent" />
			</div>
			<h2
				id="landing-closing-heading"
				className={cn(
					LANDING_HEADING_CLASS,
					"sm:text-[clamp(3rem,4.2vw,5rem)]",
				)}
			>
				{headingLines.map((line) => (
					<span key={line} className="block">
						{line}
					</span>
				))}
			</h2>
			<div className="mt-8 flex flex-wrap justify-center gap-2">
				{children ?? (
					<>
						<LandingSignUpLink />
						<LandingLookAroundLink />
					</>
				)}
			</div>
		</section>
	);
}
