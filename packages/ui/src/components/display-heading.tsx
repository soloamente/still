import { cn } from "@still/ui/lib/utils";
import type { ComponentProps } from "react";

/** Allo, light weight, tight tracking — large editorial headings. */
export function DisplayHeading({
	as: Tag = "h2",
	className,
	...props
}: ComponentProps<"h2"> & { as?: "h1" | "h2" | "h3" }) {
	return (
		<Tag
			className={cn(
				"text-balance font-light font-sans text-foreground leading-[1.04] tracking-[-0.02em]",
				className,
			)}
			{...props}
		/>
	);
}
