"use client";

import { type ReactNode, useEffect, useRef } from "react";

/**
 * A step's title. Takes focus on arrival so a screen reader starts here, unless
 * the step opens on a field.
 */
export function OnboardingStepHeading({
	title,
	takesFocus = true,
	children,
}: {
	title: string;
	takesFocus?: boolean;
	children?: ReactNode;
}) {
	const ref = useRef<HTMLHeadingElement>(null);
	useEffect(() => {
		if (takesFocus) ref.current?.focus({ preventScroll: true });
	}, [takesFocus]);
	return (
		<div className="flex flex-col items-center gap-2 text-center">
			{/* Focused by script only, never by Tab, so it needs no ring. */}
			<h1
				className="text-balance font-semibold text-3xl text-foreground tracking-tight outline-none sm:text-4xl"
				ref={ref}
				tabIndex={-1}
			>
				{title}
			</h1>
			{children ? (
				<p className="max-w-md text-pretty text-base text-muted-foreground">
					{children}
				</p>
			) : null}
		</div>
	);
}
