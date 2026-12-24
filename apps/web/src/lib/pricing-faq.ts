/** Hash + landmark for the pricing Q&A — keep in sync with the section `id`. */
export const PRICING_FAQ_SECTION_ID = "questions";

/** Heading id for `aria-labelledby` on the Q&A landmark. */
export const PRICING_FAQ_HEADING_ID = "pricing-faq-heading";

export type PricingFaqLink = {
	href: string;
	label: string;
};

export type PricingFaqAnswerPart =
	| { type: "text"; text: string }
	| { type: "link"; href: string; label: string };

export type PricingFaqItem = {
	id: string;
	question: string;
	/** Plain sentences for the accordion and FAQPage JSON-LD — no markup. */
	answerPlain: string;
	links?: readonly PricingFaqLink[];
};

/** Questions people ask before paying. Every answer describes today's product. */
export const PRICING_FAQ_ITEMS: readonly PricingFaqItem[] = [
	{
		id: "still-free",
		question: "What's included on Still?",
		answerPlain:
			"Your diary, ratings, reviews, lists, watchlist, activity from people you follow and this year in review. It costs nothing, and you don't need a card to sign up.",
	},
	{
		id: "plans-differ",
		question: "How do the plans build on each other?",
		answerPlain:
			"Each plan has everything in the one before it, then adds more. Compare the plans to see every feature.",
		links: [{ href: "#compare", label: "Compare the plans" }],
	},
	{
		id: "change-or-cancel",
		question: "Can I switch or cancel later?",
		answerPlain:
			"Yes, at any time in Subscription settings. Your diary, reviews and lists stay when you cancel.",
		links: [
			{ href: "/me/settings/subscription", label: "Subscription settings" },
		],
	},
	{
		id: "annual-billing",
		question: "Why does yearly billing show a monthly price?",
		answerPlain:
			"So you can compare the plans. You pay the yearly amount once, and it's written under the price.",
	},
	{
		id: "devoted",
		question: "Why would I pay for Devoted?",
		answerPlain:
			"To support Sense. Today you get everything in Immersed plus a ring and card only Devoted has. The other Devoted perks aren't ready, so don't choose it for those yet.",
	},
	{
		id: "coming-dates",
		question: "When do the missing features arrive?",
		answerPlain:
			"We haven't set dates. The public roadmap shows where each one stands, and you can vote for the ones you want first.",
		links: [{ href: "/roadmap", label: "public roadmap" }],
	},
	{
		id: "friend-invite",
		question: "How do friend invites work?",
		answerPlain:
			"A friend's invite takes 10% off your first Attuned or Immersed payment. When people join through your invite, you earn rewards.",
	},
];

/** Split a plain answer so one in-copy label can render as a real link. */
export function splitFaqAnswerWithLinks(
	answer: string,
	links: readonly PricingFaqLink[],
): PricingFaqAnswerPart[] {
	const link = links[0];
	if (!link) {
		return [{ type: "text", text: answer }];
	}

	const index = answer.indexOf(link.label);
	if (index < 0) {
		return [{ type: "text", text: answer }];
	}

	const before = answer.slice(0, index);
	const after = answer.slice(index + link.label.length);
	const parts: PricingFaqAnswerPart[] = [];
	if (before) {
		parts.push({ type: "text", text: before });
	}
	parts.push({ type: "link", href: link.href, label: link.label });
	if (after) {
		parts.push({ type: "text", text: after });
	}
	return parts;
}

export type PricingFaqJsonLd = {
	"@context": "https://schema.org";
	"@type": "FAQPage";
	"@id": string;
	mainEntity: Array<{
		"@type": "Question";
		name: string;
		acceptedAnswer: {
			"@type": "Answer";
			text: string;
		};
	}>;
};

/** FAQPage JSON-LD for `/pricing` — origin must be the request host. */
export function buildPricingFaqJsonLd(origin: string): PricingFaqJsonLd {
	const trimmed = origin.replace(/\/$/, "");
	return {
		"@context": "https://schema.org",
		"@type": "FAQPage",
		"@id": `${trimmed}/pricing#${PRICING_FAQ_SECTION_ID}`,
		mainEntity: PRICING_FAQ_ITEMS.map((item) => ({
			"@type": "Question",
			name: item.question,
			acceptedAnswer: {
				"@type": "Answer",
				text: item.answerPlain,
			},
		})),
	};
}
