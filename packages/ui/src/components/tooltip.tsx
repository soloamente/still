"use client";

import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import { cn } from "@still/ui/lib/utils";

/** First tooltip waits for intent; neighbours then open at once while one was just open. */
const TOOLTIP_OPEN_DELAY_MS = 500;
const TOOLTIP_CLOSE_DELAY_MS = 80;
const TOOLTIP_SKIP_WINDOW_MS = 300;

function TooltipProvider({
	delay = TOOLTIP_OPEN_DELAY_MS,
	closeDelay = TOOLTIP_CLOSE_DELAY_MS,
	timeout = TOOLTIP_SKIP_WINDOW_MS,
	...props
}: TooltipPrimitive.Provider.Props) {
	return (
		<TooltipPrimitive.Provider
			data-slot="tooltip-provider"
			delay={delay}
			closeDelay={closeDelay}
			timeout={timeout}
			{...props}
		/>
	);
}

function Tooltip({ ...props }: TooltipPrimitive.Root.Props) {
	return <TooltipPrimitive.Root data-slot="tooltip" {...props} />;
}

function TooltipTrigger({ ...props }: TooltipPrimitive.Trigger.Props) {
	return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />;
}

function TooltipContent({
	className,
	positionerClassName,
	portalContainer,
	side = "top",
	sideOffset = 8,
	align = "center",
	children,
	...props
}: TooltipPrimitive.Popup.Props &
	Pick<TooltipPrimitive.Positioner.Props, "side" | "sideOffset" | "align"> & {
		/** Override portal target (e.g. native `<dialog>` top layer). */
		portalContainer?: HTMLElement | null;
		positionerClassName?: string;
	}) {
	return (
		<TooltipPrimitive.Portal container={portalContainer ?? undefined}>
			<TooltipPrimitive.Positioner
				side={side}
				sideOffset={sideOffset}
				align={align}
				className={cn("z-[60] outline-none", positionerClassName)}
			>
				<TooltipPrimitive.Popup
					data-slot="tooltip-content"
					className={cn(
						// Inverted ink so tooltips don't read like `bg-background` inputs or `bg-card` sheets.
						"w-fit max-w-[16rem] text-balance rounded-xl bg-foreground px-3 py-2 text-center text-background text-xs leading-snug shadow-mobbin-xl outline-none ring-0",
						className,
					)}
					{...props}
				>
					{children}
				</TooltipPrimitive.Popup>
			</TooltipPrimitive.Positioner>
		</TooltipPrimitive.Portal>
	);
}

/** Caret that points at the trigger — must live inside `TooltipContent`. */
function TooltipArrow({ className, ...props }: TooltipPrimitive.Arrow.Props) {
	return (
		<TooltipPrimitive.Arrow
			data-slot="tooltip-arrow"
			className={cn(
				"z-50 size-2.5 rotate-45 rounded-[2px] bg-foreground fill-foreground",
				className,
			)}
			{...props}
		/>
	);
}

export {
	Tooltip,
	TooltipArrow,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
};
