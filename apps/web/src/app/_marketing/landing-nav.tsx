import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import type { ReactNode } from "react";

import { LANDING_NAV, LANDING_SIGN_UP } from "./landing-content";
import { LandingNavScrim } from "./landing-nav-scrim";
import { LANDING_FOCUS_CLASS } from "./landing-section";

const LINK_CLASS = cn(
	"inline-flex h-11 select-none items-center whitespace-nowrap rounded-full px-2 font-medium font-sans text-base text-foreground transition-[background-color,opacity] duration-200 lg:px-4 min-[360px]:px-3",
	LANDING_FOCUS_CLASS,
);

/**
 * Sense on the left with the places to browse beside it, the two ways in on
 * the right. Phones keep the name and the two ways in; the rest is in the footer.
 */
export function LandingNav({
	account = <LandingNavGuest />,
}: {
	/** The right side, for a page that signed-in people open too. */
	account?: ReactNode;
}) {
	return (
		<header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-8 sm:pt-5">
			<LandingNavScrim />
			<nav
				aria-label="Main"
				className="relative flex w-full items-center justify-between"
			>
				<div className="flex items-center gap-2 lg:gap-6">
					<Link
						href={LANDING_NAV.home.href}
						className={cn(
							LINK_CLASS,
							"font-semibold text-2xl tracking-[-0.03em]",
						)}
					>
						{LANDING_NAV.home.label}
					</Link>
					<ul className="hidden items-center md:flex">
						{LANDING_NAV.links.map((link) => (
							<li key={link.href}>
								<Link
									href={link.href}
									className={cn(
										LINK_CLASS,
										"[@media(hover:hover)]:hover:bg-foreground/12",
									)}
								>
									{link.label}
								</Link>
							</li>
						))}
					</ul>
				</div>
				<div className="flex items-center gap-1">{account}</div>
			</nav>
		</header>
	);
}

export function LandingNavGuest() {
	return (
		<>
			<Link
				href={LANDING_NAV.signIn.href}
				className={cn(
					LINK_CLASS,
					"[@media(hover:hover)]:hover:bg-foreground/12",
				)}
			>
				{LANDING_NAV.signIn.label}
			</Link>
			<Link
				href={LANDING_SIGN_UP.href}
				className={cn(
					LINK_CLASS,
					"bg-foreground px-3 text-card lg:px-5 min-[360px]:px-4 [@media(hover:hover)]:hover:opacity-90",
				)}
			>
				{LANDING_SIGN_UP.label}
			</Link>
		</>
	);
}

/** For someone who already has an account. */
export function LandingNavOpenApp() {
	return (
		<Link
			href="/home"
			className={cn(
				LINK_CLASS,
				"bg-foreground px-4 text-card lg:px-5 [@media(hover:hover)]:hover:opacity-90",
			)}
		>
			Open Sense
		</Link>
	);
}
