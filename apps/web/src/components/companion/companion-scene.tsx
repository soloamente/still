import { cn } from "@still/ui/lib/utils";
import type { MotionValue } from "motion/react";
import { motion } from "motion/react";
import type { ReactNode } from "react";

import {
	LANDING_BODY_CLASS,
	LANDING_HEADING_CLASS,
} from "@/app/_marketing/landing-section";

import type { FadeStyle } from "./companion-story";

/** Words on one side, the thing itself on the other. */
export function CompanionScene({
	id,
	heading,
	body,
	shown,
	className,
	children,
	visual,
}: {
	id: string;
	heading: string;
	body: string;
	shown: MotionValue<number>;
	className?: string;
	/** Under the words. */
	children?: ReactNode;
	visual: ReactNode;
}) {
	return (
		<section
			aria-labelledby={id}
			className={cn("companion-scene px-4 pt-24 sm:px-10", className)}
		>
			<div
				className={cn(
					"mx-auto w-full max-w-[96rem] min-[120rem]:max-w-[120rem]",
					"flex h-full flex-col justify-end gap-6 pb-4 sm:max-lg:pb-[12svh] lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-12 lg:pb-0",
				)}
			>
				<motion.div
					style={{ "--shown": shown, "--rise": "24px" } as FadeStyle}
					className="companion-fade max-lg:text-center"
				>
					<h2 id={id} className={LANDING_HEADING_CLASS}>
						{heading}
					</h2>
					<p className={cn(LANDING_BODY_CLASS, "max-lg:mx-auto")}>{body}</p>
					{children}
				</motion.div>
				<div className="flex justify-center">{visual}</div>
			</div>
		</section>
	);
}
