"use client";

import { CheckGlyph12 } from "@still/ui/icons/nucleo-ui/CheckGlyph12";
import IconShareOut from "@still/ui/icons/share-out";
import { cn } from "@still/ui/lib/utils";
import { useState } from "react";

import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import { DetailViewSegmentToolbar } from "@/components/ui/detail-view-segment-toolbar";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { toast } from "@/lib/toast";

const COPIED_MS = 1600;

/** Tabs in the middle, Share on the right: the same header as a film or game. */
export function MusicDetailTopBar<T extends string>({
	title,
	tabs,
	tab,
	onTabChange,
}: {
	title: string;
	tabs?: readonly { id: T; label: string }[];
	tab?: T;
	onTabChange?: (tab: T) => void;
}) {
	const [isCopied, setIsCopied] = useState(false);

	async function share() {
		try {
			await navigator.clipboard.writeText(
				`${window.location.origin}${window.location.pathname}`,
			);
			setIsCopied(true);
			window.setTimeout(() => setIsCopied(false), COPIED_MS);
		} catch {
			toast.error("Couldn't copy the link");
		}
	}

	return (
		<header className="relative z-10 grid w-full grid-cols-[minmax(2.5rem,1fr)_minmax(0,auto)_minmax(2.5rem,1fr)] items-center gap-2">
			<div />
			{tabs && tab ? (
				<DetailViewSegmentToolbar
					aria-label="Sections"
					surface="card"
					className="min-w-0 max-w-full shrink"
					value={tab}
					tabs={tabs}
					renderTab={({ id, label, active, className, ...props }) => (
						<button
							type="button"
							className={className}
							{...props}
							onClick={() => onTabChange?.(id)}
							aria-current={active ? "page" : undefined}
						>
							{label}
						</button>
					)}
				/>
			) : (
				<div />
			)}
			<div className="flex justify-end">
				<DetailMotionButton
					type="button"
					motionVariant="chrome"
					className={cn(
						"inline-flex size-10 items-center justify-center gap-2 rounded-full bg-background font-medium text-foreground text-sm sm:w-auto sm:pr-3 sm:pl-4",
						"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground",
						DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
					)}
					onClick={() => void share()}
					aria-label={isCopied ? "Link copied" : `Copy link for ${title}`}
					iconSwapKey={isCopied ? "copied" : "share"}
				>
					<span className="hidden sm:inline">
						{isCopied ? "Copied" : "Share"}
					</span>
					{isCopied ? (
						<CheckGlyph12 className="size-3.5 shrink-0" aria-hidden />
					) : (
						<IconShareOut size="20px" className="shrink-0 opacity-90" />
					)}
				</DetailMotionButton>
			</div>
		</header>
	);
}
