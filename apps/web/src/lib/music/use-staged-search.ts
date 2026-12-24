"use client";

import { useMusicResource } from "./music-client";

/**
 * A music search in two answers. The first comes in about a second; the whole one
 * adds more below it and can take several, so it never holds up the first.
 */
export function useStagedSearch<T>(
	kind: "albums" | "songs" | "artists",
	query: string | null,
) {
	const path =
		query === null
			? null
			: `search?kind=${kind}&q=${encodeURIComponent(query)}`;
	const first = useMusicResource<T>(path && `${path}&stage=first`);
	const isFirstDone = first.status !== "loading";
	const whole = useMusicResource<T>(isFirstDone ? path : null);
	const isWholeDone =
		isFirstDone && path !== null && whole.status !== "loading";
	return {
		data: whole.data ?? first.data,
		/** Nothing more is coming. */
		isDone: isWholeDone,
		hasFailed: isWholeDone && !whole.data && !first.data,
		reload: () => {
			first.reload();
			whole.reload();
		},
	};
}
