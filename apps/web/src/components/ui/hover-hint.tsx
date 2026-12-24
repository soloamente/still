"use client";

import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@still/ui/components/tooltip";
import type { ReactElement } from "react";

type HoverHintProps = {
	/** Extra help only. The control still needs its own visible or `aria-label` name. */
	label: string | null | undefined;
	children: ReactElement;
};

/** Styled stand-in for the native `title` attribute: works on keyboard focus too. */
export function HoverHint({ label, children }: HoverHintProps) {
	if (!label) return children;

	return (
		<Tooltip>
			<TooltipTrigger render={children} />
			<TooltipContent side="bottom" positionerClassName="z-[260]">
				{label}
			</TooltipContent>
		</Tooltip>
	);
}
