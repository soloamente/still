import { MonoLabel } from "@still/ui/components/mono-label";
import { cn } from "@still/ui/lib/utils";
import type { ReactNode } from "react";

export type NumberedCard = {
	key: string;
	title: string;
	body?: ReactNode;
	icon?: ReactNode;
};

/** 01 / 02 / 03 editorial cards on the raised surface. */
export function NumberedCards({
	cards,
	className,
}: {
	cards: NumberedCard[];
	className?: string;
}) {
	if (cards.length === 0) return null;
	return (
		<ol className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-3", className)}>
			{cards.map((card, index) => (
				<li
					key={card.key}
					className="flex flex-col gap-3 rounded-[1.25rem] bg-card p-5"
				>
					<div className="flex items-center justify-between">
						<MonoLabel>{String(index + 1).padStart(2, "0")}</MonoLabel>
						{card.icon}
					</div>
					<p className="font-light text-foreground text-xl tracking-[-0.01em]">
						{card.title}
					</p>
					{card.body ? (
						<div className="text-muted-foreground text-sm">{card.body}</div>
					) : null}
				</li>
			))}
		</ol>
	);
}
