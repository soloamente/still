import { cn } from "@still/ui/lib/utils";

import { AddToChromeLink } from "@/components/companion/companion-actions";

import { LANDING_EXTENSION } from "./landing-content";
import { LandingExtensionNotice } from "./landing-extension-notice";
import {
	LANDING_BODY_CLASS,
	LANDING_HEADING_CLASS,
	LANDING_PANEL_CLASS,
} from "./landing-section";
import { LandingQuietLink } from "./landing-sign-up-link";
import { LandingWidePicture } from "./landing-wide-picture";

/** The browser extension's own notice, over the episode that just ended. */
export function LandingExtension() {
	return (
		<section
			aria-labelledby="landing-extension-heading"
			className={cn(
				LANDING_PANEL_CLASS,
				"flex min-h-[40rem] flex-col justify-between gap-12 px-4 pt-16 pb-4 sm:px-10 sm:pt-20 sm:pb-10 lg:min-h-[36rem] lg:flex-row lg:items-end lg:px-[max(2.5rem,calc((100%-91rem)/2))] lg:pb-16",
			)}
		>
			<div aria-hidden className="absolute inset-0 -z-10">
				<LandingWidePicture
					src={LANDING_EXTENSION.picture}
					wideSrc={LANDING_EXTENSION.widePicture}
					sizes="(max-width: 639px) 340vw, 130vw"
					className="object-cover"
				/>
				<div className="absolute inset-0 bg-linear-to-b from-black/80 via-50% via-black/50 to-black/40 lg:bg-linear-to-r lg:from-black/85 lg:via-black/45 lg:to-black/10" />
			</div>
			<div className="flex flex-col items-center text-center lg:items-start lg:text-left">
				<h2 id="landing-extension-heading" className={LANDING_HEADING_CLASS}>
					{LANDING_EXTENSION.heading}
				</h2>
				<p className={cn(LANDING_BODY_CLASS, "text-foreground/90")}>
					{LANDING_EXTENSION.body}
				</p>
				<div className="mt-7 flex flex-wrap justify-center gap-2 lg:justify-start">
					<AddToChromeLink className="[@media(pointer:coarse)]:hidden" />
					<LandingQuietLink
						href={LANDING_EXTENSION.href}
						label={LANDING_EXTENSION.linkLabel}
						className="bg-black/55 [@media(hover:hover)]:hover:bg-black/70"
					/>
				</div>
			</div>
			<LandingExtensionNotice
				status={LANDING_EXTENSION.status}
				ask={LANDING_EXTENSION.ask}
				dismiss={LANDING_EXTENSION.dismiss}
				save={LANDING_EXTENSION.save}
				className="mx-auto sm:mr-0 lg:max-w-[25rem] lg:p-5"
			/>
		</section>
	);
}
