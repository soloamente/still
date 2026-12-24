import { cn } from "@still/ui/lib/utils";
import type { ReactNode } from "react";

import { DetailMotionButton } from "@/components/movie/detail-motion-pressable";

/** A fact that opens search filtered by it; plain when it can't. */
export function GameFactBadge({
	label,
	icon,
	onSearch,
	searchLabel = `Search games: ${label}`,
	className,
}: {
	label: string;
	icon: ReactNode;
	onSearch?: () => void;
	/** What the button is called, when it is not a games search. */
	searchLabel?: string;
	className?: string;
}) {
	const badgeClass = cn(
		"inline-flex min-h-10 max-w-full items-center gap-2 rounded-full bg-card px-3.5 py-1.5 text-left font-medium text-foreground text-sm leading-tight",
		className,
	);
	if (!onSearch) {
		return (
			<span className={badgeClass}>
				{icon}
				{label}
			</span>
		);
	}
	return (
		<DetailMotionButton
			type="button"
			onClick={onSearch}
			aria-label={searchLabel}
			className={cn(
				badgeClass,
				// Its own layer, or the letters jump between pixels as it grows.
				"transition-opacity will-change-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background [@media(hover:hover)]:hover:opacity-80",
			)}
		>
			{icon}
			{label}
		</DetailMotionButton>
	);
}
