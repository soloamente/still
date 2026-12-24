import { ArrowUpRightGlyph18 } from "@still/ui/icons/nucleo-ui/ArrowUpRightGlyph18";
import { cn } from "@still/ui/lib/utils";

import { ServiceMark } from "@/components/music/service-mark";
import type { ListenLink } from "@/lib/music/music-format";

/** Where to hear the whole thing. Says which links are only a search. */
export function ListenLinks({
	links,
	what = "album",
	className,
}: {
	links: ListenLink[];
	what?: "album" | "song";
	className?: string;
}) {
	return (
		<ul className={cn("grid gap-2 sm:grid-cols-2", className)}>
			{links.map(({ service, url, isDirect }) => (
				<li key={service}>
					<a
						href={url}
						target="_blank"
						rel="noreferrer"
						className="flex min-h-16 items-center gap-3 rounded-2xl bg-background px-4 outline-none transition-transform duration-150 ease-out focus-visible:ring-2 focus-visible:ring-foreground active:scale-[0.98] motion-reduce:transition-none"
					>
						<span className="flex size-6 items-center justify-center">
							<ServiceMark service={service} />
						</span>
						<span className="min-w-0 flex-1">
							<span className="block font-medium text-foreground">
								{service}
							</span>
							<span className="block text-muted-foreground text-sm">
								{isDirect ? `Open the ${what}` : "Search for it"}
							</span>
						</span>
						<ArrowUpRightGlyph18
							className="size-4 text-muted-foreground"
							aria-hidden
						/>
					</a>
				</li>
			))}
		</ul>
	);
}
