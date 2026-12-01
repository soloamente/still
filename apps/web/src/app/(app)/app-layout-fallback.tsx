import { Skeleton } from "@still/ui/components/skeleton";
import AppLoading from "./loading";

/**
 * Static shell painted while the `(app)` layout resolves the session.
 * Mirrors `AppShell` gutters (`px-[15px]`) and the sticky chrome height so the
 * real shell swaps in without a layout jump. No request data — safe to prerender.
 */
export function AppLayoutFallback() {
	return (
		<div className="relative flex min-h-svh flex-col bg-background">
			<div
				role="status"
				aria-busy="true"
				aria-label="Loading"
				className="relative flex min-h-svh flex-1 flex-col gap-6 px-[15px] pt-3"
			>
				<div className="flex h-12 items-center justify-between gap-4">
					<Skeleton className="h-10 w-28 rounded-full" />
					<Skeleton className="h-10 w-full max-w-md rounded-full" />
					<Skeleton className="size-10 rounded-full" />
				</div>
				<AppLoading />
			</div>
		</div>
	);
}
