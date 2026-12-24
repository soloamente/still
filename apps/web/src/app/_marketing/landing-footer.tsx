import { cn } from "@still/ui/lib/utils";
import Link from "next/link";

import { CopyrightYear } from "@/components/app/copyright-year";
import { APP_NAME } from "@/lib/app-brand";
import { LANDING_FOOTER } from "./landing-content";
import { LANDING_FOCUS_CLASS, LANDING_WIDTH_CLASS } from "./landing-section";

/** Continues the closing picture's colour, so the page ends as one scene. */
export function LandingFooter() {
	return (
		<footer className="bg-(--landing-end) px-6 pt-16 pb-10 font-sans sm:px-10 sm:pt-24">
			<div
				className={cn(
					LANDING_WIDTH_CLASS,
					"flex flex-col gap-14 lg:flex-row lg:items-start lg:justify-between lg:gap-16",
				)}
			>
				<p
					aria-hidden
					className="select-none font-semibold text-[clamp(4rem,8vw,9rem)] text-foreground leading-[0.75] tracking-[-0.06em] max-lg:order-last lg:mt-[0.05em]"
				>
					{APP_NAME}
				</p>
				<nav
					aria-label="Site"
					className="grid grid-cols-2 gap-x-10 gap-y-10 sm:grid-cols-3 lg:gap-x-16"
				>
					{LANDING_FOOTER.columns.map((column) => (
						<div key={column.id}>
							<h2 className="text-base text-foreground/65">{column.label}</h2>
							<ul className="mt-2">
								{column.links.map((link) => (
									<li key={link.href}>
										<Link
											href={link.href}
											className={cn(
												"inline-flex min-h-11 items-center rounded-md font-medium text-foreground text-lg underline-offset-4 sm:text-xl [@media(hover:hover)]:hover:underline",
												LANDING_FOCUS_CLASS,
											)}
										>
											{link.label}
										</Link>
									</li>
								))}
							</ul>
						</div>
					))}
				</nav>
			</div>
			<div
				className={cn(
					LANDING_WIDTH_CLASS,
					"mt-14 flex flex-col gap-2 text-foreground/65 text-sm sm:mt-20 sm:flex-row sm:justify-between sm:gap-10",
				)}
			>
				<p>
					© <CopyrightYear /> {APP_NAME}
				</p>
				<p className="max-w-[72ch] text-pretty">
					{LANDING_FOOTER.tmdbAttribution}
				</p>
			</div>
		</footer>
	);
}
