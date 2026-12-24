"use client";

import { cn } from "@still/ui/lib/utils";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { LANDING_MAIN_PILL_CLASS } from "@/app/_marketing/landing-sign-up-link";

/** The roadmap couldn't be read. Trying again keeps the rest of the page. */
export function RoadmapError() {
	const router = useRouter();
	const [isPending, startTransition] = useTransition();
	return (
		<div role="alert" className="py-24 text-center sm:py-32">
			<h2 className="font-semibold text-3xl text-foreground tracking-tight">
				Couldn't load the roadmap
			</h2>
			<p className="mt-3 text-foreground/75 text-lg">
				We can't reach it right now. Try again in a moment.
			</p>
			<button
				type="button"
				aria-disabled={isPending}
				onClick={() => {
					if (!isPending) startTransition(() => router.refresh());
				}}
				className={cn(LANDING_MAIN_PILL_CLASS, "mt-8 min-w-36 cursor-pointer")}
			>
				{isPending ? "Trying…" : "Try again"}
			</button>
		</div>
	);
}
