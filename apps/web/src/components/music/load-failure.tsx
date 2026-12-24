"use client";

import { Button } from "@still/ui/components/button";

/** Never an empty state: says loading failed and offers another go. */
export function LoadFailure({
	what,
	onRetry,
}: {
	/** "albums", "notes". */
	what: string;
	onRetry: () => void;
}) {
	return (
		<div
			role="alert"
			className="flex min-h-[30vh] flex-col items-center justify-center gap-4 px-4 py-12 text-center"
		>
			<p className="font-medium text-foreground">Couldn't load {what}</p>
			<Button type="button" size="pill" onClick={onRetry}>
				Try again
			</Button>
		</div>
	);
}
