import type { PlanTierId } from "@still/plans";
import { cn } from "@still/ui/lib/utils";
import Link from "next/link";

import {
	LANDING_BODY_CLASS,
	LANDING_FOCUS_CLASS,
	LANDING_HEADING_CLASS,
} from "@/app/_marketing/landing-section";
import { LandingQuietLink } from "@/app/_marketing/landing-sign-up-link";
import { RoadmapStatusMark } from "@/components/roadmap/roadmap-status-mark";
import {
	type ComingFeature,
	PRICING_TIER_ORDER,
} from "@/lib/pricing-tier-display";

const GROUP_LABELS: Record<PlanTierId, string> = {
	still: "For everyone",
	attuned: "From Attuned",
	immersed: "From Immersed",
	devoted: "For Devoted",
};

/** Promises, kept apart from what people pay for today. */
export function PricingComing({ features }: { features: ComingFeature[] }) {
	if (features.length === 0) return null;
	const groups = PRICING_TIER_ORDER.map((planId) => ({
		planId,
		features: features.filter((feature) => feature.planId === planId),
	})).filter((group) => group.features.length > 0);

	return (
		<section
			id="coming"
			aria-labelledby="pricing-coming-heading"
			className="scroll-mt-28 pt-24 sm:pt-40"
		>
			<div className="flex flex-col items-center gap-6">
				<div>
					<h2
						id="pricing-coming-heading"
						className={cn(LANDING_HEADING_CLASS, "text-center")}
					>
						Still to come
					</h2>
					<p className={cn(LANDING_BODY_CLASS, "mx-auto text-center")}>
						None of this is ready and no dates are set. Choose a plan for what
						it does today.
					</p>
				</div>
				<LandingQuietLink href="/roadmap" label="Vote on the roadmap" />
			</div>

			<div className="mt-10 columns-1 gap-3 sm:mt-14 lg:columns-2 lg:gap-4">
				{groups.map((group) => (
					<section
						key={group.planId}
						aria-labelledby={`coming-${group.planId}`}
						className="mb-3 break-inside-avoid rounded-[2rem] bg-background p-3 sm:rounded-[2.25rem] lg:mb-4"
					>
						<h3
							id={`coming-${group.planId}`}
							className="px-3 pt-3 pb-2 font-semibold text-2xl tracking-tight sm:px-4"
						>
							{GROUP_LABELS[group.planId]}
						</h3>
						<ul>
							{group.features.map((feature) => (
								<li key={feature.id}>
									<Link
										href={feature.href}
										className={cn(
											"block rounded-3xl px-3 py-4 transition-[background-color] duration-150 sm:px-4 [@media(hover:hover)]:hover:bg-foreground/6",
											LANDING_FOCUS_CLASS,
										)}
									>
										<span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
											<span className="font-medium text-lg">
												{feature.name}
											</span>
											<RoadmapStatusMark
												status={feature.status}
												className="self-center text-base"
											/>
										</span>
										<span className="mt-1 block max-w-[52ch] text-pretty text-base text-foreground/75">
											{feature.description}
										</span>
									</Link>
								</li>
							))}
						</ul>
					</section>
				))}
			</div>
		</section>
	);
}
