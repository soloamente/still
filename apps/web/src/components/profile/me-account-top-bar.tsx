"use client";

import { ChevronLeftGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronLeftGlyph18";
import { cn } from "@still/ui/lib/utils";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { DetailMotionButtonWrap } from "@/components/movie/detail-motion-pressable";
import { useSettingsBehind } from "@/components/profile/settings-layer";
import {
	isMeAccountSettingsIndex,
	ME_ACCOUNT_NAV_ITEMS,
	resolveMeAccountNavPath,
} from "@/lib/me-account-nav";

/** Phone settings bar: back on the left, section `h1` in the middle. */
export function MeAccountTopBar({
	onBack,
	onLeave,
}: {
	/** From a section to the list. */
	onBack: () => void;
	/** Out of Settings. */
	onLeave: () => void;
}) {
	const { label } = useSettingsBehind();
	const pathname = usePathname() ?? "";
	const [isScrolled, setIsScrolled] = useState(false);

	const resolvedNav = resolveMeAccountNavPath(pathname);
	const sectionTitle =
		ME_ACCOUNT_NAV_ITEMS.find((item) => item.href === resolvedNav)?.label ??
		"Settings";

	const onIndex = isMeAccountSettingsIndex(pathname);

	useEffect(() => {
		// Same scroll scrim as `/home` sticky chrome and `ProfileTopBar`.
		const onScroll = () => {
			setIsScrolled(window.scrollY > 2);
		};

		onScroll();
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => window.removeEventListener("scroll", onScroll);
	}, []);

	// Raised `bg-card` on canvas — avoid `hover:bg-muted/*` (Calm: muted ≈ card).
	const pill = cn(
		"inline-flex min-h-10 max-w-full cursor-pointer items-center gap-2 rounded-full py-2 pr-4 pl-3 font-medium text-sm transition-colors duration-200 ease-out",
		"bg-card text-foreground [@media(hover:hover)]:hover:bg-foreground/10",
		"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
	);

	return (
		<header
			className={cn(
				"sticky top-0 z-30 w-full overflow-visible bg-background",
				"after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-[clamp(7rem,42svh,18rem)] after:bg-[linear-gradient(180deg,var(--background)_0%,color-mix(in_oklab,var(--background)_92%,transparent)_14%,color-mix(in_oklab,var(--background)_68%,transparent)_38%,color-mix(in_oklab,var(--background)_32%,transparent)_68%,transparent_100%)] after:opacity-0 after:transition-opacity after:duration-300 after:ease-out after:content-[''] motion-reduce:after:transition-none",
				isScrolled && "after:opacity-100",
			)}
		>
			{/* Equal side tracks so the section title stays optically centered. */}
			<div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-2.5 py-2 sm:gap-3 sm:px-3">
				<div className="flex min-w-0 justify-start">
					<DetailMotionButtonWrap>
						<button
							type="button"
							className={pill}
							onClick={onIndex ? onLeave : onBack}
						>
							<ChevronLeftGlyph18 aria-hidden className="size-4 shrink-0" />
							<span className="truncate">{onIndex ? label : "Settings"}</span>
						</button>
					</DetailMotionButtonWrap>
				</div>
				<h1 className="min-w-0 truncate px-1 text-center font-semibold text-base text-foreground tracking-tight sm:text-lg">
					{onIndex ? "Settings" : sectionTitle}
				</h1>
				<div />
			</div>
		</header>
	);
}
