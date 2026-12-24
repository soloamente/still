import { cn } from "@still/ui/lib/utils";
import Link from "next/link";

import { LANDING_LOOK_AROUND, LANDING_SIGN_UP } from "./landing-content";

const PILL_CLASS =
	"inline-flex h-12 select-none items-center justify-center rounded-full px-6 font-medium font-sans text-base transition-[opacity,background-color] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-card active:opacity-85";

/** The same looks for links that are not pages: downloads, stores, jumps. */
export const LANDING_MAIN_PILL_CLASS = cn(
	PILL_CLASS,
	"bg-foreground text-card [@media(hover:hover)]:hover:opacity-90",
);
export const LANDING_QUIET_PILL_CLASS = cn(
	PILL_CLASS,
	"bg-foreground/12 text-foreground [@media(hover:hover)]:hover:bg-foreground/18",
);

/** The page's one main action: in the top, the logging example and the closing. */
export function LandingSignUpLink({
	label = LANDING_SIGN_UP.label,
	className,
}: {
	label?: string;
	className?: string;
}) {
	return (
		<Link
			href={LANDING_SIGN_UP.href}
			className={cn(LANDING_MAIN_PILL_CLASS, className)}
		>
			{label}
		</Link>
	);
}

/** The quieter button beside the main one, or alone on a card. */
export function LandingQuietLink({
	href,
	label,
	className,
}: {
	href: string;
	label: string;
	className?: string;
}) {
	return (
		<Link href={href} className={cn(LANDING_QUIET_PILL_CLASS, className)}>
			{label}
		</Link>
	);
}

/** Opens the app as a guest, for people who want to see it first. */
export function LandingLookAroundLink() {
	return (
		<LandingQuietLink
			href={LANDING_LOOK_AROUND.href}
			label={LANDING_LOOK_AROUND.label}
		/>
	);
}
