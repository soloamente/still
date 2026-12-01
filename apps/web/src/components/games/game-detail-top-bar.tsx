"use client";

import IconShareOut from "@still/ui/icons/share-out";
import { cn } from "@still/ui/lib/utils";
import { Check } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";
import { DetailViewSegmentToolbar } from "@/components/ui/detail-view-segment-toolbar";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";

export type GameDetailTab = "about" | "buy" | "community" | "achievements";

const TABS: { id: GameDetailTab; label: string }[] = [
	{ id: "about", label: "Info" },
	{ id: "buy", label: "Where to buy" },
	{ id: "community", label: "Community" },
	{ id: "achievements", label: "Achievements" },
];

/**
 * Game view header inside the raised detail card — same chrome as film detail.
 * Floats over the hero backdrop on Info and stays under the sticky home header
 * (z-20). The left cell stays empty for the live viewer count.
 */
export function GameDetailTopBar({
	title,
	tab,
	onTabChange,
	showAchievements = false,
}: {
	title: string;
	tab: GameDetailTab;
	onTabChange: (tab: GameDetailTab) => void;
	/** Only games on Steam have an Achievements tab. */
	showAchievements?: boolean;
}) {
	const tabs = showAchievements
		? TABS
		: TABS.filter((entry) => entry.id !== "achievements");
	const pathname = usePathname();
	const [shareCopied, setShareCopied] = useState(false);

	const pill = cn(
		"inline-flex min-h-10 items-center gap-2 rounded-full px-4 py-2 font-medium text-sm transition-colors duration-200 ease-out",
		"bg-background text-foreground",
		DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
		"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
	);

	async function handleShare() {
		const href =
			typeof window !== "undefined"
				? `${window.location.origin}${pathname}${window.location.search}`
				: pathname;
		try {
			await navigator.clipboard.writeText(href);
			setShareCopied(true);
			toast.success("Link copied");
			window.setTimeout(() => setShareCopied(false), 1600);
		} catch {
			toast.error("Couldn't copy link");
		}
	}

	return (
		<header className="relative z-10 w-full">
			<div className="grid w-full grid-cols-[minmax(2.5rem,1fr)_minmax(0,auto)_minmax(2.5rem,1fr)] items-center gap-2">
				<div className="min-w-0" />
				<DetailViewSegmentToolbar
					aria-label="Game sections"
					surface="card"
					className="min-w-0 max-w-full shrink"
					value={tab}
					tabs={tabs}
					renderTab={({ id, label, active, className, ...props }) => (
						<button
							type="button"
							className={className}
							{...props}
							onClick={() => onTabChange(id)}
							aria-current={active ? "page" : undefined}
						>
							{label}
						</button>
					)}
				/>
				<div className="flex min-w-0 items-center justify-end gap-2">
					<DetailMotionButton
						type="button"
						motionVariant="chrome"
						className={cn(
							pill,
							"pr-3 max-sm:size-10 max-sm:justify-center max-sm:gap-0 max-sm:p-0 max-sm:pr-0",
						)}
						onClick={() => void handleShare()}
						aria-label={shareCopied ? "Link copied" : `Copy link for ${title}`}
						iconSwapKey={shareCopied ? "copied" : "share"}
					>
						<span className="hidden sm:inline">
							{shareCopied ? "Copied" : "Share"}
						</span>
						{shareCopied ? (
							<Check className="size-4 shrink-0 opacity-90" aria-hidden />
						) : (
							<IconShareOut size="20px" className="shrink-0 opacity-90" />
						)}
					</DetailMotionButton>
				</div>
			</div>
		</header>
	);
}
