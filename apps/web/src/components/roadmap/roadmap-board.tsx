"use client";

import { memo, useDeferredValue } from "react";

import {
	GuestAccountProvider,
	openGuestAccountDialog,
} from "@/components/auth/guest-account-dialog";
import { findRoadmapItem, type RoadmapItem } from "@/lib/roadmap";
import { useRoadmapVotes } from "@/lib/use-roadmap-votes";
import { useStableCallback } from "@/lib/use-stable-callback";

import { RoadmapActionsProvider } from "./roadmap-context";
import { RoadmapItemDialog } from "./roadmap-item-dialog";
import { RoadmapMostWanted } from "./roadmap-most-wanted";
import { RoadmapPlan } from "./roadmap-plan";
import { RoadmapSuggest } from "./roadmap-suggest";
import { RoadmapTabs } from "./roadmap-tabs";
import { RoadmapTimeline } from "./roadmap-timeline";
import { type RoadmapView, useRoadmapAddress } from "./use-roadmap-address";

const VIEWS = [
	{ id: "plan", label: "Plan" },
	{ id: "timeline", label: "Timeline" },
	{ id: "wanted", label: "Most wanted" },
] as const;

/** Everything on the page that reacts: views, votes, details, suggestions. */
export function RoadmapBoard({
	items,
	now,
}: {
	items: readonly RoadmapItem[];
	/** From the server, so both renders agree on where today is. */
	now: string;
}) {
	const votes = useRoadmapVotes();
	const address = useRoadmapAddress();
	// The pressed tab moves first; the list behind it follows.
	const shownView = useDeferredValue(address.view);
	const openItem = findRoadmapItem(items, address.openId);
	const isGone = address.openId !== null && openItem === null;

	const open = useStableCallback((item: RoadmapItem) =>
		address.openItem(item.id),
	);
	const vote = useStableCallback((item: RoadmapItem) => {
		if (votes.isSessionPending) return;
		if (votes.isSignedIn) {
			votes.toggle(item);
			return;
		}
		address.returnToItem(item.id);
		openGuestAccountDialog();
	});

	return (
		<GuestAccountProvider>
			<RoadmapActionsProvider votes={votes} vote={vote} open={open}>
				{isGone ? (
					<p role="status" className="pb-8 text-foreground/80 text-lg">
						That feature is no longer on the roadmap. Here is everything else.
					</p>
				) : null}
				{items.length > 0 ? (
					<>
						<RoadmapTabs
							label="View"
							value={address.view}
							options={VIEWS}
							onChange={address.setView}
							className="mb-10 w-full bg-background sm:mb-14 sm:w-[27rem]"
						/>
						<View view={shownView} items={items} now={now} />
					</>
				) : (
					<div className="py-16 text-center sm:py-24">
						<h2 className="font-semibold text-3xl text-foreground tracking-tight">
							Nothing on the roadmap yet
						</h2>
						<p className="mt-3 text-foreground/75 text-lg">
							Be the first to say what should be on it.
						</p>
					</div>
				)}
				<div className="pt-24 pb-24 sm:pt-40 sm:pb-32">
					<RoadmapSuggest
						items={items}
						shouldFocus={address.isSuggesting}
						onGuest={() => {
							address.returnToSuggest();
							openGuestAccountDialog();
						}}
					/>
				</div>
				<RoadmapItemDialog item={openItem} onClose={address.closeItem} />
			</RoadmapActionsProvider>
		</GuestAccountProvider>
	);
}

const View = memo(function View({
	view,
	items,
	now,
}: {
	view: RoadmapView;
	items: readonly RoadmapItem[];
	now: string;
}) {
	switch (view) {
		case "plan":
			return <RoadmapPlan items={items} />;
		case "timeline":
			return <RoadmapTimeline items={items} now={new Date(now)} />;
		case "wanted":
			return <RoadmapMostWanted items={items} />;
		default: {
			const unreachable: never = view;
			return unreachable;
		}
	}
});
