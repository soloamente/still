"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Loads something once for each id, as ids come up. A failed load is dropped,
 * so the id is tried again the next time it appears.
 */
export function useLoadedById<T>(
	ids: readonly number[],
	load: (id: number) => Promise<T>,
): ReadonlyMap<number, T> {
	const [loaded, setLoaded] = useState<ReadonlyMap<number, T>>(new Map());
	const requestedRef = useRef(new Set<number>());
	const loadRef = useRef(load);
	loadRef.current = load;
	const idsKey = ids.join(",");

	useEffect(() => {
		if (idsKey === "") return;
		for (const id of idsKey.split(",").map(Number)) {
			if (requestedRef.current.has(id)) continue;
			requestedRef.current.add(id);
			loadRef.current(id).then(
				(value) => setLoaded((prev) => new Map(prev).set(id, value)),
				(error: unknown) => {
					console.error("[suggestions] extra failed to load", id, error);
					requestedRef.current.delete(id);
				},
			);
		}
	}, [idsKey]);

	return loaded;
}
