"use client";

import { LoadFailure } from "@/components/music/load-failure";

/** The outside catalogue can be down while the rest of Sense works. */
export default function MusicError({ reset }: { reset: () => void }) {
	return (
		<div className="flex flex-1 items-center justify-center rounded-[2rem] bg-card">
			<LoadFailure what="this page" onRetry={reset} />
		</div>
	);
}
