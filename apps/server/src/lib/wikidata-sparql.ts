const WIKIDATA_SPARQL = "https://query.wikidata.org/sparql";
const RETRY_MS = 1200;

/** Busy or rate limited: worth one more try. A bad query is not. */
function isRetryable(status: number): boolean {
	return status === 429 || status >= 500;
}

/**
 * One SPARQL read with a single retry when Wikidata is busy. `null` means the
 * read failed, so callers can tell an outage from an empty answer.
 */
export async function fetchWikidataJson(
	query: string,
	options: { userAgent: string; timeoutMs: number; retryMs?: number },
): Promise<unknown | null> {
	const url = new URL(WIKIDATA_SPARQL);
	url.searchParams.set("query", query);
	url.searchParams.set("format", "json");
	const request = () =>
		fetch(url, {
			headers: {
				Accept: "application/sparql-results+json",
				"User-Agent": options.userAgent,
			},
			signal: AbortSignal.timeout(options.timeoutMs),
		});
	try {
		let res = await request();
		if (isRetryable(res.status)) {
			await new Promise((resolve) =>
				setTimeout(resolve, options.retryMs ?? RETRY_MS),
			);
			res = await request();
		}
		return res.ok ? await res.json() : null;
	} catch {
		return null;
	}
}
