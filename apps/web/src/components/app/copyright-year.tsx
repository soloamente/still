"use client";

import { useSyncExternalStore } from "react";

/**
 * Module-scope year from when this bundle was built. Cache Components refuses
 * `new Date()` during a prerender, so the server snapshot uses this constant
 * and the browser swaps in the live year after hydration (same value outside
 * New Year's week).
 */
const BUNDLE_YEAR = new Date().getFullYear();

const subscribeNever = () => () => {};

/** `© {year}` footers — prerender-safe current year. */
export function CopyrightYear() {
	const year = useSyncExternalStore(
		subscribeNever,
		() => new Date().getFullYear(),
		() => BUNDLE_YEAR,
	);
	return <>{year}</>;
}
