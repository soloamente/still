import { DisplayHeading } from "@still/ui/components/display-heading";
import { MonoLabel } from "@still/ui/components/mono-label";
import { cn } from "@still/ui/lib/utils";

export type StatStripItem = {
	key: string;
	value: string;
	caption: string;
	accent?: boolean;
};

/** Big figures over mono captions; gaps instead of dividers. */
export function StatStrip({
	items,
	className,
}: {
	items: StatStripItem[];
	className?: string;
}) {
	if (items.length === 0) return null;
	return (
		<dl className={cn("grid grid-cols-2 gap-8 sm:grid-cols-4", className)}>
			{items.map((item) => (
				<div key={item.key} className="flex flex-col gap-2">
					<dt className="order-2">
						<MonoLabel>{item.caption}</MonoLabel>
					</dt>
					<dd className="order-1">
						<DisplayHeading
							as="h3"
							className={cn(
								"text-4xl tabular-nums sm:text-5xl",
								item.accent && "text-primary",
							)}
						>
							{item.value}
						</DisplayHeading>
					</dd>
				</div>
			))}
		</dl>
	);
}
