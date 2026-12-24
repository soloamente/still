"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { errorCopy } from "@/lib/error-copy";
import type { RoadmapItem } from "@/lib/roadmap";
import { toast } from "@/lib/toast";
import { useStableCallback } from "@/lib/use-stable-callback";

type VoteState = {
	voted: Record<string, boolean>;
	/** Newer totals than the page was built with. */
	counts: Record<string, number>;
};

export type RoadmapVotes = {
	isVoted: (item: RoadmapItem) => boolean;
	count: (item: RoadmapItem) => number;
	/** Turns this person's vote on or off. Signed-in people only. */
	toggle: (item: RoadmapItem) => void;
	isSignedIn: boolean;
	isSessionPending: boolean;
};

const EMPTY: VoteState = { voted: {}, counts: {} };

async function sendVote(id: string, voted: boolean) {
	const { data, error } = await api.api.roadmap
		.items({ id })
		.vote.post({ voted });
	if (error || !data) {
		const written = typeof error?.value === "string" ? error.value : "";
		throw new Error(written || "Couldn't save your vote. Try again.");
	}
	return data;
}

/**
 * Votes show at once and are put back if saving fails. Quick repeated presses
 * send one request at a time and settle on the last press.
 */
export function useRoadmapVotes(): RoadmapVotes {
	const { data: session, isPending } = authClient.useSession();
	const userId = session?.user.id ?? null;
	const [state, setState] = useState<VoteState>(EMPTY);
	const wanted = useRef(new Map<string, boolean>());
	const sending = useRef(new Set<string>());

	useEffect(() => {
		setState(EMPTY);
		if (!userId) return;
		let isCurrent = true;
		api.api.roadmap.me
			.get()
			.then(({ data }) => {
				if (!isCurrent || !data) return;
				const mine = data.votes;
				setState((prev) => ({
					// Anything pressed while this loaded is newer than the answer.
					voted: {
						...Object.fromEntries(Object.keys(mine).map((id) => [id, true])),
						...prev.voted,
					},
					counts: { ...mine, ...prev.counts },
				}));
			})
			.catch((error) => console.error("[roadmap] votes failed", error));
		return () => {
			isCurrent = false;
		};
	}, [userId]);

	const isVoted = (item: RoadmapItem) => state.voted[item.id] ?? false;
	const count = (item: RoadmapItem) => state.counts[item.id] ?? item.votes;

	const settle = async (item: RoadmapItem, saved: boolean, total: number) => {
		if (sending.current.has(item.id)) return;
		sending.current.add(item.id);
		let confirmed = { voted: saved, votes: total };
		try {
			while (wanted.current.get(item.id) !== confirmed.voted) {
				confirmed = await sendVote(
					item.id,
					wanted.current.get(item.id) ?? false,
				);
			}
		} catch (error) {
			toast.failed(
				errorCopy(error, "Couldn't save your vote. Try again."),
				() => press(item, !confirmed.voted, confirmed),
			);
		} finally {
			sending.current.delete(item.id);
			const { voted, votes } = confirmed;
			setState((prev) => ({
				voted: { ...prev.voted, [item.id]: voted },
				counts: { ...prev.counts, [item.id]: votes },
			}));
		}
	};

	const press = (
		item: RoadmapItem,
		next: boolean,
		now: { voted: boolean; votes: number },
	) => {
		wanted.current.set(item.id, next);
		const step = next === now.voted ? 0 : next ? 1 : -1;
		setState((prev) => ({
			voted: { ...prev.voted, [item.id]: next },
			counts: { ...prev.counts, [item.id]: Math.max(0, now.votes + step) },
		}));
		void settle(item, now.voted, now.votes);
	};

	const toggle = useStableCallback((item: RoadmapItem) => {
		const voted = isVoted(item);
		press(item, !voted, { voted, votes: count(item) });
	});

	// Every row listens to this, so it only changes when a vote does.
	return useMemo(
		() => ({
			isVoted: (item) => state.voted[item.id] ?? false,
			count: (item) => state.counts[item.id] ?? item.votes,
			toggle,
			isSignedIn: Boolean(userId),
			isSessionPending: isPending,
		}),
		[state, toggle, userId, isPending],
	);
}
