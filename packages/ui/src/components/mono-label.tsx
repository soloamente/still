import { cn } from "@still/ui/lib/utils";
import type { ComponentProps } from "react";

/** TwelveLabs-style eyebrow/caption: Geist Mono, uppercase, tracked. */
export function MonoLabel({ className, ...props }: ComponentProps<"span">) {
	return (
		<span
			className={cn(
				"font-mono text-[11px] text-muted-foreground uppercase leading-none tracking-[0.08em]",
				className,
			)}
			{...props}
		/>
	);
}
