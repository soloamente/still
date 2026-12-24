"use client";

import { cn } from "@still/ui/lib/utils";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

import { useSettingsSurface } from "@/components/profile/settings-surface-context";
import { readPageSlideMs } from "@/lib/css-duration";
import { meAccountNavIndex } from "@/lib/me-account-nav";

/** transitions.dev page side-by-side: slide and blur between settings sections. */
export function MeAccountRouteTransition({
	path,
	renderSection,
}: {
	path: string;
	renderSection: (path: string) => ReactNode;
}) {
	const { scrollToTop } = useSettingsSurface();
	const [shownPath, setShownPath] = useState(path);
	const [leavingPath, setLeavingPath] = useState<string | null>(null);
	const [direction, setDirection] = useState<"forward" | "back">("forward");
	const [isActive, setIsActive] = useState(false);

	// During render, so the section that is leaving is never unmounted first.
	if (shownPath !== path) {
		setShownPath(path);
		setLeavingPath(shownPath);
		setDirection(
			meAccountNavIndex(path) >= meAccountNavIndex(shownPath)
				? "forward"
				: "back",
		);
		setIsActive(false);
	}

	const settledPath = useRef(path);
	useLayoutEffect(() => {
		if (settledPath.current === path) return;
		settledPath.current = path;
		// Before paint, so a long section never hands its scroll to the next one.
		scrollToTop();

		const frame = window.requestAnimationFrame(() => setIsActive(true));
		const timeoutId = window.setTimeout(() => {
			setLeavingPath(null);
			setIsActive(false);
		}, readPageSlideMs());
		return () => {
			window.cancelAnimationFrame(frame);
			window.clearTimeout(timeoutId);
		};
	}, [path, scrollToTop]);

	const isAnimating = leavingPath !== null && leavingPath !== path;

	return (
		<div
			className={cn(
				"t-page-slide relative flex min-h-0 w-full min-w-0 flex-1 flex-col",
				isAnimating && "is-animating",
				isAnimating && isActive && "is-active",
			)}
			data-direction={direction}
		>
			{isAnimating ? (
				<section
					key={leavingPath}
					className="t-page is-exit flex h-full min-h-0 flex-col"
					aria-hidden
					inert
				>
					{renderSection(leavingPath)}
				</section>
			) : null}
			<section
				key={path}
				className="t-page is-enter flex h-full min-h-0 flex-col"
			>
				{renderSection(path)}
			</section>
		</div>
	);
}
