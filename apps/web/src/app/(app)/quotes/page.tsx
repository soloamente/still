import { redirect } from "next/navigation";

import { legacyQuotesRedirect } from "@/lib/saved-page";

export const dynamic = "force-dynamic";

type QuotesSearchParams = Record<string, string | string[] | undefined>;

function toUrlSearchParams(sp: QuotesSearchParams): URLSearchParams {
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(sp)) {
		if (typeof value === "string") params.set(key, value);
		else if (Array.isArray(value)) {
			for (const entry of value) params.append(key, entry);
		}
	}
	return params;
}

/** Legacy `/quotes` URLs open Saved on the Quotes pill. */
export default async function QuotesPage({
	searchParams,
}: {
	searchParams: Promise<QuotesSearchParams>;
}) {
	const sp = await searchParams;
	redirect(legacyQuotesRedirect(toUrlSearchParams(sp)));
}
