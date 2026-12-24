import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

/**
 * Warm a lobby's full RSC payload (dynamic data included) before the patron
 * goes back to it from a detail page, diary, etc.
 *
 * Why: the router cache keeps a visited dynamic page for `staleTimes.dynamic`
 * (120s, `next.config.ts`). Past that, going back commits the lobby's
 * `loading.tsx` first — no poster tiles — so the detail card has nothing to
 * morph back into and the view transition never runs. A plain `prefetch`
 * only fetches the static shell of a dynamic route, which has the same
 * problem. A full prefetch on hover/focus/press intent lands the real lobby
 * in the cache, so the back navigation commits with its tiles.
 */

/** One full prefetch per lobby URL per window — hover can fire repeatedly. */
const WARM_THROTTLE_MS = 30_000;

const lastWarmAt = new Map<string, number>();

/** `PrefetchKind.FULL` — the enum lives in Next internals, the value is stable. */
const FULL_PREFETCH = { kind: "full" } as unknown as Parameters<
	AppRouterInstance["prefetch"]
>[1];

export function warmLobbyForReturn(
	router: Pick<AppRouterInstance, "prefetch">,
	href: string,
): void {
	const now = Date.now();
	const last = lastWarmAt.get(href);
	if (last !== undefined && now - last < WARM_THROTTLE_MS) return;
	lastWarmAt.set(href, now);
	router.prefetch(href, FULL_PREFETCH);
}
