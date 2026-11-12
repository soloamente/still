import { redirect } from "next/navigation";

import { legacyWatchlistRedirect } from "@/lib/saved-page";

export const dynamic = "force-dynamic";

type WatchlistSearchParams = Record<string, string | string[] | undefined>;

function toUrlSearchParams(sp: WatchlistSearchParams): URLSearchParams {
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(sp)) {
		if (typeof value === "string") params.set(key, value);
		else if (Array.isArray(value)) {
			for (const entry of value) params.append(key, entry);
		}
	}
	return params;
}

/** Legacy `/watchlist` URLs open Saved on the Watchlist pill. */
export default async function WatchlistPage({
	searchParams,
}: {
	searchParams: Promise<WatchlistSearchParams>;
}) {
	const sp = await searchParams;
	redirect(legacyWatchlistRedirect(toUrlSearchParams(sp)));
}
