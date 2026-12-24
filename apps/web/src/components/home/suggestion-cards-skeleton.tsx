import { ShimmerBone } from "@still/ui/components/skeleton-shimmer";
import type { CSSProperties } from "react";

import "@/components/home/suggestion-cards.css";

/** Same card sizes and places as the real row, so nothing moves when it lands. */
export function SuggestionCardsSkeleton({ label }: { label: string }) {
	return (
		<div className="suggestion-row" role="status" aria-busy>
			<p className="sr-only">{label}</p>
			<div
				aria-hidden
				className="suggestion-rail"
				style={{ "--start": 1, overflow: "hidden" } as CSSProperties}
			>
				<div className="suggestion-track">
					{[-1, 0, 1].map((away) => (
						<div
							key={away}
							className="suggestion-slot"
							style={
								{
									"--near-start": away === 0 ? 1 : 0,
									"--away-start": away,
								} as CSSProperties
							}
						>
							<div className="suggestion-card bg-card!">
								<ShimmerBone className="absolute inset-0 rounded-none bg-card" />
								{away === 0 ? <CardCopyBones /> : null}
							</div>
						</div>
					))}
				</div>
			</div>
		</div>
	);
}

/** Title, facts and the two buttons, where the card puts them. */
function CardCopyBones() {
	return (
		<div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 px-5 pb-5 *:bg-foreground/8 sm:gap-4 sm:pb-[calc(var(--card-w)*0.032)]">
			<div className="h-[clamp(3.25rem,6cqw,6rem)] w-[min(60%,24rem)] rounded-3xl" />
			<div className="my-1 h-5 w-44 rounded-full" />
			<div className="flex w-full max-w-[22rem] gap-2 bg-transparent! *:h-12 *:rounded-full *:bg-foreground/8">
				<div className="flex-1" />
				<div className="w-12" />
			</div>
		</div>
	);
}
