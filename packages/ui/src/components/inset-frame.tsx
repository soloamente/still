import { cn } from "@still/ui/lib/utils";
import type { ComponentProps } from "react";

/** Large rounded band set in from the page gutter. `tone` alternates surfaces; never a border. */
export function InsetFrame({
	tone = "background",
	className,
	...props
}: ComponentProps<"section"> & { tone?: "background" | "card" }) {
	return (
		<section
			className={cn(
				"rounded-[1.75rem] p-5 sm:rounded-[2rem] sm:p-8",
				tone === "background" ? "bg-background" : "bg-card",
				className,
			)}
			{...props}
		/>
	);
}
