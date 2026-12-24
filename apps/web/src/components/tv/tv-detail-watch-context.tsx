"use client";

import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useRef,
} from "react";

import { useTvDetailUserState } from "@/components/tv/use-tv-detail-user-state";
import { useTvWatch } from "@/components/tv/use-tv-watch";

type TvDetailWatchContextValue = {
	tvId: number;
	title: string;
	tvWatch: ReturnType<typeof useTvWatch>;
	userState: ReturnType<typeof useTvDetailUserState>;
};

const TvDetailWatchContext = createContext<TvDetailWatchContextValue | null>(
	null,
);

/** Single hydration point for TV detail diary + progress (avoids duplicate fetches). */
export function TvDetailWatchProvider({
	tvId,
	title,
	posterUrl,
	averageRating,
	children,
}: {
	tvId: number;
	title: string;
	posterUrl?: string | null;
	averageRating?: number | null;
	children: ReactNode;
}) {
	const tvWatch = useTvWatch(tvId);
	const userState = useTvDetailUserState(tvId, title, {
		posterUrl,
		averageRating,
	});

	// Finishing a season or the show adds diary rows on the server, so progress
	// changes from anywhere on the page load the diary again.
	const { hydrated: logsHydrated, refreshUserState } = userState;
	const refreshRef = useRef(refreshUserState);
	refreshRef.current = refreshUserState;
	const progressKey = tvWatch.hydrated
		? `${tvWatch.watchedKeySet.size}:${tvWatch.watch?.status ?? ""}`
		: null;
	const seenKey = useRef<string | null>(null);
	useEffect(() => {
		if (!logsHydrated || progressKey === null) return;
		const isChange =
			seenKey.current !== null && seenKey.current !== progressKey;
		seenKey.current = progressKey;
		if (isChange) void refreshRef.current();
	}, [logsHydrated, progressKey]);

	return (
		<TvDetailWatchContext.Provider value={{ tvId, title, tvWatch, userState }}>
			{children}
		</TvDetailWatchContext.Provider>
	);
}

export function useTvDetailWatchContext() {
	const ctx = useContext(TvDetailWatchContext);
	if (!ctx) {
		throw new Error(
			"useTvDetailWatchContext must be used within TvDetailWatchProvider",
		);
	}
	return ctx;
}
