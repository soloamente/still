"use client";

import { XmarkGlyph18 } from "@still/ui/icons/nucleo-ui/XmarkGlyph18";
import { cn } from "@still/ui/lib/utils";
import {
	Dialog,
	DialogBackdrop,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@ui-sdk/react/dialog";
import { useState } from "react";

import {
	DIALOG_BACKDROP_CLASS,
	DIALOG_CONTENT_CLASS,
} from "@/components/profile/settings-confirm";
import { isVotable, itemDateLabel, type RoadmapItem } from "@/lib/roadmap";
import { toast } from "@/lib/toast";

import { useRoadmapActions } from "./roadmap-context";
import { RoadmapStatusMark } from "./roadmap-status-mark";
import { RoadmapVoteButton } from "./roadmap-vote-button";

const CONTROL_CLASS =
	"cursor-pointer rounded-full bg-background text-foreground outline-none transition-[background-color,scale] duration-150 focus-visible:ring-2 focus-visible:ring-white active:scale-[0.96] motion-reduce:active:scale-100 [@media(hover:hover)]:hover:bg-foreground/15";

async function copyLink(item: RoadmapItem): Promise<void> {
	const url = `${window.location.origin}/roadmap?item=${encodeURIComponent(item.id)}`;
	try {
		await navigator.clipboard.writeText(url);
		toast.success("Link copied");
	} catch {
		toast.failed("Couldn't copy the link. Try again.", () => copyLink(item));
	}
}

function closedNote(item: RoadmapItem): string | null {
	if (isVotable(item.status)) return null;
	return item.status === "released"
		? "This one is out, so voting has closed."
		: "Work has started, so voting has closed.";
}

/** A feature in full. It has its own address, so people can share it. */
export function RoadmapItemDialog({
	item,
	onClose,
}: {
	item: RoadmapItem | null;
	onClose: () => void;
}) {
	const { votes, vote } = useRoadmapActions();
	// Keeps the words in place while the dialog closes.
	const [shown, setShown] = useState(item);
	if (item && item !== shown) setShown(item);
	if (!shown) return null;
	const note = closedNote(shown);

	return (
		<Dialog
			open={item !== null}
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
		>
			<DialogBackdrop className={DIALOG_BACKDROP_CLASS} />
			<DialogContent
				data-lenis-prevent
				className={cn(
					"landing-canvas",
					DIALOG_CONTENT_CLASS,
					"font-sans md:w-[min(92vw,36rem)] md:p-8",
				)}
			>
				<div className="flex items-start justify-between gap-4">
					<p className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 text-base text-foreground/75">
						<RoadmapStatusMark
							status={shown.status}
							className="text-foreground"
						/>
						{shown.status === "exploring" ? null : (
							<span>{itemDateLabel(shown)}</span>
						)}
						{shown.area ? <span>{shown.area}</span> : null}
					</p>
					<button
						type="button"
						aria-label="Close"
						onClick={onClose}
						className={cn(
							CONTROL_CLASS,
							"-mt-1 -mr-1 flex size-11 shrink-0 items-center justify-center",
						)}
					>
						<XmarkGlyph18 aria-hidden className="size-4" />
					</button>
				</div>
				<DialogTitle className="mt-3 text-balance font-semibold text-2xl leading-tight tracking-tight sm:text-3xl">
					{shown.title}
				</DialogTitle>
				<DialogDescription className="mt-3 text-pretty text-foreground/85 text-lg">
					{shown.summary}
				</DialogDescription>
				{shown.details ? (
					<p className="mt-4 whitespace-pre-line text-pretty text-base text-foreground/75 leading-relaxed">
						{shown.details}
					</p>
				) : null}
				{note ? (
					<p className="mt-6 text-base text-foreground/75">{note}</p>
				) : null}
				<div className="mt-6 flex flex-wrap items-center justify-between gap-3">
					<RoadmapVoteButton
						item={shown}
						count={votes.count(shown)}
						isVoted={votes.isVoted(shown)}
						onToggle={() => vote(shown)}
						hasWord
						className={cn(
							isVotable(shown.status) &&
								!votes.isVoted(shown) &&
								"bg-background",
						)}
					/>
					<button
						type="button"
						onClick={() => copyLink(shown)}
						className={cn(CONTROL_CLASS, "h-11 px-5 font-medium text-sm")}
					>
						Copy link
					</button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
