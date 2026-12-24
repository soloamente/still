type PricedOffer = {
	id: string;
	storeName: string;
	priceText: string | null;
	savingsPercent: number | null;
	href: string | null;
	source?: "itad" | "ggdeals";
};

/** "$1,234.50" → amount and currency mark. The API formats prices as en-US. */
function parsePrice(
	text: string | null,
): { amount: number; currency: string } | null {
	if (!text) return null;
	const amount = Number(text.replace(/[^\d.]/g, ""));
	if (!/\d/.test(text) || !Number.isFinite(amount)) return null;
	return { amount, currency: text.replace(/[\d.,\s]/g, "") };
}

export function isFreePrice(text: string | null): boolean {
	return parsePrice(text)?.amount === 0;
}

/**
 * The cheapest named store. GG.deals rows are totals across many shops, some
 * of them resellers, so they never win. Mixed currencies can't be compared.
 */
export function bestGameOffer<T extends PricedOffer>(
	offers: readonly T[],
): T | null {
	const priced = offers.flatMap((offer) => {
		const price = parsePrice(offer.priceText);
		return price && offer.source !== "ggdeals" ? [{ offer, price }] : [];
	});
	const currency = priced[0]?.price.currency;
	if (priced.some(({ price }) => price.currency !== currency)) return null;
	const [first, ...rest] = priced;
	if (!first) return null;
	return rest.reduce(
		(best, entry) => (entry.price.amount < best.price.amount ? entry : best),
		first,
	).offer;
}

/** The one store that beats every other; null when there's no other, or a tie. */
export function soleCheapestOfferId(
	offers: readonly PricedOffer[],
): string | null {
	const best = bestGameOffer(offers);
	if (!best) return null;
	const others = offers.filter(
		(offer) => offer.id !== best.id && offer.source !== "ggdeals",
	);
	const prices = others.flatMap((offer) => parsePrice(offer.priceText) ?? []);
	const lowest = parsePrice(best.priceText)?.amount;
	if (prices.length === 0) return null;
	return prices.some((price) => price.amount === lowest) ? null : best.id;
}

/** Short line for the Info tab; null when nothing has a price. */
export function gamePriceTeaser(offers: readonly PricedOffer[]): string | null {
	const best = bestGameOffer(offers);
	if (!best?.priceText) return null;
	return isFreePrice(best.priceText)
		? `Free at ${best.storeName}`
		: `From ${best.priceText} at ${best.storeName}`;
}
