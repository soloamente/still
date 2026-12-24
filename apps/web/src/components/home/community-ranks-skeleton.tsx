import { ShimmerBone } from "@still/ui/components/skeleton-shimmer";

const PANEL_CLASSNAMES = [
	"order-2 h-72 sm:order-1",
	"order-1 col-span-2 h-88 sm:order-2 sm:col-span-1 sm:h-100",
	"order-3 h-72",
] as const;
const ROW_KEYS = ["a", "b", "c", "d", "e"] as const;

/** The rank board's shape: three panels, the standing line, then rows. */
export function CommunityRanksSkeleton() {
	return (
		<div
			className="mx-auto flex w-full max-w-4xl flex-col gap-6 pt-2"
			aria-busy
			aria-live="polite"
		>
			<p className="sr-only">Loading ranks…</p>
			<div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1.2fr_1fr]">
				{PANEL_CLASSNAMES.map((className) => (
					<ShimmerBone
						key={className}
						className={`rounded-[1.75rem] bg-background ${className}`}
						aria-hidden
					/>
				))}
			</div>
			<div className="h-6" />
			<div className="flex flex-col gap-2">
				{ROW_KEYS.map((key) => (
					<ShimmerBone
						key={key}
						className="h-16 w-full rounded-2xl bg-background"
						aria-hidden
					/>
				))}
			</div>
		</div>
	);
}
