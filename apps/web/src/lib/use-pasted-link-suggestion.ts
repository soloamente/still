"use client";

import { useCallback, useEffect, useState } from "react";

import type { CatalogueLinkTarget } from "@/lib/pasted-catalogue-link";
import {
	fetchPastedLinkMatch,
	type PastedLinkMatch,
} from "@/lib/pasted-link-match";
import type { TextRange } from "@/lib/textarea-edit";

type PastedLink = TextRange & { target: CatalogueLinkTarget };

/**
 * Looks up the link just pasted. The link is already in the text by then, so a
 * slow, failed or dismissed lookup leaves the paste exactly as it was.
 */
export function usePastedLinkSuggestion() {
	const [link, setLink] = useState<PastedLink | null>(null);
	const [match, setMatch] = useState<PastedLinkMatch | null>(null);

	const offer = useCallback((next: PastedLink) => {
		setMatch(null);
		setLink(next);
	}, []);
	const dismiss = useCallback(() => {
		setMatch(null);
		setLink(null);
	}, []);

	useEffect(() => {
		if (!link) return;
		const ctrl = new AbortController();
		fetchPastedLinkMatch(link.target, ctrl.signal)
			.then((found) => {
				if (!ctrl.signal.aborted) setMatch(found);
			})
			.catch((error: unknown) => {
				if (ctrl.signal.aborted) return;
				// Nothing to tell the writer: their link is still there.
				console.warn("Couldn't look up the pasted link", error);
			});
		return () => ctrl.abort();
	}, [link]);

	return { link, match, offer, dismiss };
}
