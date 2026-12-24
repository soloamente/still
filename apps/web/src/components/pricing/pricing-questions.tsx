import { cn } from "@still/ui/lib/utils";
import Link from "next/link";

import { LandingFaq } from "@/app/_marketing/landing-lower";
import { LANDING_FOCUS_CLASS } from "@/app/_marketing/landing-section";
import {
	PRICING_FAQ_ITEMS,
	PRICING_FAQ_SECTION_ID,
	splitFaqAnswerWithLinks,
} from "@/lib/pricing-faq";

const ITEMS = PRICING_FAQ_ITEMS.map((item) => ({
	id: item.id,
	question: item.question,
	answer: splitFaqAnswerWithLinks(item.answerPlain, item.links ?? []).map(
		(part) =>
			part.type === "text" ? (
				part.text
			) : (
				<Link
					key={part.href}
					href={part.href}
					className={cn(
						"rounded-sm text-foreground underline underline-offset-4",
						LANDING_FOCUS_CLASS,
					)}
				>
					{part.label}
				</Link>
			),
	),
}));

export function PricingQuestions() {
	return (
		<div id={PRICING_FAQ_SECTION_ID} className="-mx-4 scroll-mt-10 sm:-mx-10">
			<LandingFaq heading="Questions" items={ITEMS} />
		</div>
	);
}
