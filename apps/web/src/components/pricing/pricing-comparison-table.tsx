import type { PlanTierId } from "@still/plans";
import { cn } from "@still/ui/lib/utils";

import {
	LANDING_BODY_CLASS,
	LANDING_HEADING_CLASS,
} from "@/app/_marketing/landing-section";
import { PricingCheckIcon } from "@/components/pricing/pricing-check-icon";
import type {
	PublicPlanFeature,
	PublicPlanTier,
} from "@/lib/fetch-public-plans";
import {
	buildPricingComparisonSections,
	PRICING_PICK_TIER_ID,
	tierIncludesFeature,
} from "@/lib/pricing-tier-display";

const GROUP_LABELS: Record<PlanTierId, string> = {
	still: "On every plan",
	attuned: "From Attuned",
	immersed: "From Immersed",
	devoted: "Only on Devoted",
};

function pickColumn(planId: string) {
	return planId === PRICING_PICK_TIER_ID && "bg-foreground/6";
}

/** Every feature that works today. A table on wide screens, a list on phones. */
export function PricingComparisonTable({ plans }: { plans: PublicPlanTier[] }) {
	const groups = buildPricingComparisonSections(plans);
	return (
		<section
			id="compare"
			aria-labelledby="pricing-compare-heading"
			className="scroll-mt-28 pt-24 sm:pt-40"
		>
			<h2
				id="pricing-compare-heading"
				className={cn(LANDING_HEADING_CLASS, "text-center")}
			>
				Compare the plans
			</h2>
			<p className={cn(LANDING_BODY_CLASS, "mx-auto text-center")}>
				Everything here works today.
			</p>

			<div className="mt-10 grid gap-3 md:hidden">
				{groups.map((group) => (
					<section
						key={group.id}
						aria-labelledby={`compare-${group.id}`}
						className="rounded-[2rem] bg-background p-6"
					>
						<h3
							id={`compare-${group.id}`}
							className="font-semibold text-2xl tracking-tight"
						>
							{GROUP_LABELS[group.id]}
						</h3>
						<ul className="mt-5 grid gap-5">
							{group.features.map((feature) => (
								<li key={feature.key ?? feature.name}>
									<FeatureWords feature={feature} />
								</li>
							))}
						</ul>
					</section>
				))}
			</div>

			<div className="mt-14 hidden rounded-[2.25rem] bg-background px-4 pb-4 md:block lg:px-6 lg:pb-6">
				<table className="w-full table-fixed border-separate border-spacing-0 text-left">
					<caption className="sr-only">What each plan includes today</caption>
					<thead>
						<tr>
							<th
								scope="col"
								className="sticky top-[4.75rem] z-10 w-[40%] rounded-tl-[2.25rem] bg-background px-3 py-5"
							>
								<span className="sr-only">Feature</span>
							</th>
							{plans.map((plan) => (
								<th
									key={plan.id}
									scope="col"
									className="sticky top-[4.75rem] z-10 bg-background py-5 text-center font-semibold text-lg"
								>
									{plan.name}
								</th>
							))}
						</tr>
					</thead>
					{groups.map((group, groupIndex) => (
						<tbody key={group.id}>
							<tr>
								<th
									scope="rowgroup"
									className={cn(
										"px-3 pb-3 font-semibold text-xl tracking-tight",
										groupIndex === 0 ? "pt-3" : "pt-10",
									)}
								>
									{GROUP_LABELS[group.id]}
								</th>
								{plans.map((plan) => (
									<td
										key={plan.id}
										className={cn(
											pickColumn(plan.id),
											groupIndex === 0 && "rounded-t-3xl",
										)}
									/>
								))}
							</tr>
							{group.features.map((feature, index) => {
								const isLast =
									groupIndex === groups.length - 1 &&
									index === group.features.length - 1;
								return (
									<tr key={feature.key ?? feature.name}>
										<th scope="row" className="px-3 py-3.5 font-normal">
											<FeatureWords feature={feature} />
										</th>
										{plans.map((plan) => {
											const isIncluded = tierIncludesFeature(
												plan.id as PlanTierId,
												feature,
												plans,
											);
											return (
												<td
													key={plan.id}
													className={cn(
														"text-center",
														pickColumn(plan.id),
														isLast && "rounded-b-3xl",
													)}
												>
													{isIncluded ? (
														<PricingCheckIcon className="mx-auto size-5" />
													) : null}
													<span className="sr-only">
														{isIncluded ? "Included" : "Not included"}
													</span>
												</td>
											);
										})}
									</tr>
								);
							})}
						</tbody>
					))}
				</table>
			</div>
		</section>
	);
}

function FeatureWords({ feature }: { feature: PublicPlanFeature }) {
	return (
		<>
			<span className="block font-medium text-lg">{feature.name}</span>
			<span className="mt-0.5 block max-w-[52ch] text-pretty text-base text-foreground/75">
				{feature.description}
			</span>
		</>
	);
}
