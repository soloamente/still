"use client";

import { cn } from "@still/ui/lib/utils";
import { useEffect, useState } from "react";

const SCROLLED_AFTER_PX = 2;

/** Fades in behind the nav once the page scrolls, so its links stay readable. */
export function LandingNavScrim() {
	const [isScrolled, setIsScrolled] = useState(false);

	useEffect(() => {
		const update = () => setIsScrolled(window.scrollY > SCROLLED_AFTER_PX);
		update();
		window.addEventListener("scroll", update, { passive: true });
		return () => window.removeEventListener("scroll", update);
	}, []);

	return (
		<div
			aria-hidden
			className={cn(
				"absolute inset-x-0 top-0 -z-10 h-28 bg-linear-to-b from-45% from-black/90 via-65% via-black/65 to-black/0 transition-opacity duration-200 motion-reduce:transition-none",
				isScrolled ? "opacity-100" : "opacity-0",
			)}
		/>
	);
}
