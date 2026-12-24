"use client";

import { useEffect, useState } from "react";

import { logoDevDomainLogoUrl } from "@/lib/logo-dev-company-logo-url";
import type { SearchDialogStudio } from "@/lib/search-dialog-studios";
import { stillApiOrigin } from "@/lib/still-api-origin";

/** Square Logo.dev plate for the Games studio rail and the committed pill. */
export function gameStudioLogoUrl(domain: string): string | null {
	return logoDevDomainLogoUrl(domain, {
		width: 128,
		height: 128,
		format: "jpg",
		theme: "dark",
		retina: true,
	});
}

/**
 * Curated game studios for the search dialog.
 * Logos are built in the browser so the publishable Logo.dev key stays on the web app.
 */
export function useSearchDialogGameStudios(enabled: boolean) {
	const [studios, setStudios] = useState<SearchDialogStudio[]>([]);
	const [loading, setLoading] = useState(false);
	const [loaded, setLoaded] = useState(false);

	useEffect(() => {
		if (!enabled) {
			setStudios([]);
			setLoading(false);
			setLoaded(false);
			return;
		}
		setLoading(true);
		setLoaded(false);
		const ctrl = new AbortController();
		const url = new URL("/api/games/studios", stillApiOrigin());
		void fetch(url, { credentials: "include", signal: ctrl.signal })
			.then(async (res) => {
				if (!res.ok) return [];
				const body = (await res.json()) as {
					studios?: { id: number; name: string; domain?: string }[];
				};
				return (body.studios ?? []).map((studio) => ({
					id: studio.id,
					name: studio.name,
					logoUrl: studio.domain ? gameStudioLogoUrl(studio.domain) : null,
					catalogue: "game" as const,
				}));
			})
			.then((next) => {
				if (!ctrl.signal.aborted) setStudios(next);
			})
			.catch(() => {
				if (!ctrl.signal.aborted) setStudios([]);
			})
			.finally(() => {
				if (!ctrl.signal.aborted) {
					setLoading(false);
					setLoaded(true);
				}
			});
		return () => ctrl.abort();
	}, [enabled]);

	return { studios, loading, loaded };
}
