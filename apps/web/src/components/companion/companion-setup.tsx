import { cn } from "@still/ui/lib/utils";

import {
	LANDING_BODY_CLASS,
	LANDING_HEADING_CLASS,
	LANDING_WIDTH_CLASS,
} from "@/app/_marketing/landing-section";
import {
	LANDING_QUIET_PILL_CLASS,
	LandingQuietLink,
} from "@/app/_marketing/landing-sign-up-link";
import {
	COMPANION_DISCORD_HELPER,
	COMPANION_SETUP,
	type CompanionStepId,
} from "@/lib/companion-page-copy";
import {
	companionDiscordHelperUrl,
	companionEdgeStoreUrl,
} from "@/lib/companion-store-urls";

import { InstallAction } from "./companion-actions";

/** Other pages link here (`#install`, `#discord-helper`), so keep both ids. */
export function CompanionSetup() {
	return (
		<section
			id="install"
			aria-labelledby="companion-setup-heading"
			className="px-4 pt-32 sm:px-10 sm:pt-48"
		>
			<div
				className={cn(
					LANDING_WIDTH_CLASS,
					"grid gap-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16",
				)}
			>
				<div className="self-start lg:sticky lg:top-32">
					<h2 id="companion-setup-heading" className={LANDING_HEADING_CLASS}>
						{COMPANION_SETUP.heading}
					</h2>
					<p className={LANDING_BODY_CLASS}>{COMPANION_SETUP.body}</p>
				</div>
				<ol className="grid gap-14 font-sans sm:gap-20">
					{COMPANION_SETUP.steps.map((step, index) => (
						<li
							key={step.id}
							id={
								step.id === "discord"
									? COMPANION_DISCORD_HELPER.anchorId
									: undefined
							}
							className="grid scroll-mt-32 grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[3.5rem_minmax(0,1fr)]"
						>
							<span
								aria-hidden
								className="font-semibold text-2xl text-foreground/55 tabular-nums tracking-tight sm:text-4xl"
							>
								{index + 1}
							</span>
							<div>
								<h3 className="font-semibold text-2xl text-foreground tracking-tight sm:text-4xl">
									{step.title}
								</h3>
								<p className="mt-3 max-w-[48ch] text-pretty text-base text-foreground/80 sm:text-xl">
									{step.body}
								</p>
								<div className="mt-5">
									<StepAction id={step.id} />
								</div>
							</div>
						</li>
					))}
				</ol>
			</div>
		</section>
	);
}

function StepAction({ id }: { id: CompanionStepId }) {
	switch (id) {
		case "install":
			return <StoreLinks />;
		case "pair":
			return (
				<LandingQuietLink
					href={COMPANION_SETUP.pairHref}
					label={COMPANION_SETUP.pairLabel}
				/>
			);
		case "discord":
			return <HelperDownload />;
		default: {
			const unreachable: never = id;
			return unreachable;
		}
	}
}

function StoreLinks() {
	const edgeUrl = companionEdgeStoreUrl();
	return (
		<div className="flex flex-wrap gap-2">
			<InstallAction />
			{edgeUrl ? (
				<a
					href={edgeUrl}
					target="_blank"
					rel="noopener noreferrer"
					className={LANDING_QUIET_PILL_CLASS}
				>
					{COMPANION_SETUP.edgeLabel}
				</a>
			) : null}
		</div>
	);
}

function HelperDownload() {
	return (
		<>
			<a
				href={companionDiscordHelperUrl()}
				download
				className={cn(LANDING_QUIET_PILL_CLASS, "hidden sm:inline-flex")}
			>
				{COMPANION_DISCORD_HELPER.downloadLabel}
			</a>
			<p className="font-medium text-base text-foreground sm:hidden">
				{COMPANION_DISCORD_HELPER.phoneLabel}
			</p>
			<p className="mt-3 hidden max-w-[48ch] text-pretty text-foreground/65 text-sm sm:block">
				{COMPANION_DISCORD_HELPER.note}{" "}
				{COMPANION_DISCORD_HELPER.smartScreenNote}
			</p>
		</>
	);
}
