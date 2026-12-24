/**
 * How strongly a credit stands for a person's work, so a small preview can lead with
 * the titles people know them from. TMDb votes, scaled down for smaller parts.
 */

type CreditVotes = { vote_count?: number };

/** TMDb sends no billing order for series, so a series counts as a supporting part. */
const UNKNOWN_BILLING_ORDER = 2;
const MINOR_CREW_WEIGHT = 0.2;
const LEAD_CREW_JOBS = new Set(["Director", "Creator", "Writer", "Screenplay"]);
/** Talk shows, red carpets and documentaries list people as themselves. */
const AS_THEMSELVES = /^(self|himself|herself|themselves)\b/i;

export function castCreditProminence(
	credit: CreditVotes & { character?: string; order?: number },
): number {
	if (AS_THEMSELVES.test(credit.character?.trim() ?? "")) return 0;
	const order = credit.order ?? UNKNOWN_BILLING_ORDER;
	return (credit.vote_count ?? 0) / (1 + order);
}

export function crewCreditProminence(
	credit: CreditVotes & { job?: string },
): number {
	const weight = LEAD_CREW_JOBS.has(credit.job?.trim() ?? "")
		? 1
		: MINOR_CREW_WEIGHT;
	return (credit.vote_count ?? 0) * weight;
}
