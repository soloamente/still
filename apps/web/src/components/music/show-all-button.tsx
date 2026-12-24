import { cn } from "@still/ui/lib/utils";
import type { ReactNode } from "react";

/** Opens the rest of a section that starts short. */
export function ShowAllButton({
	onClick,
	className,
	children,
}: {
	onClick: () => void;
	className?: string;
	children: ReactNode;
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			className={cn(
				"inline-flex min-h-11 cursor-pointer items-center rounded-full bg-background px-4 font-medium text-foreground text-sm tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-foreground",
				className,
			)}
		>
			{children}
		</button>
	);
}
