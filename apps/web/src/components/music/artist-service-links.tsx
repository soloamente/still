import { ServiceMark } from "@/components/music/service-mark";
import { HoverHint } from "@/components/ui/hover-hint";
import { artistLinks } from "@/lib/music/music-format";

/** The artist on every service: their own page where known, else a search. */
export function ArtistServiceLinks({
	name,
	links,
}: {
	name: string;
	links: readonly string[];
}) {
	return (
		<ul aria-label="Listen on" className="flex flex-wrap justify-center gap-2">
			{artistLinks(links, name).map(({ service, url, isDirect }) => (
				<li key={service}>
					<HoverHint label={isDirect ? service : `Search ${service}`}>
						<a
							href={url}
							target="_blank"
							rel="noreferrer"
							aria-label={
								isDirect
									? `${name} on ${service}`
									: `Search ${service} for ${name}`
							}
							className="flex size-12 items-center justify-center rounded-full bg-background text-foreground outline-none transition-transform duration-150 ease-out focus-visible:ring-2 focus-visible:ring-foreground active:scale-95 motion-reduce:transition-none [@media(hover:hover)]:hover:scale-105"
						>
							<ServiceMark service={service} />
						</a>
					</HoverHint>
				</li>
			))}
		</ul>
	);
}
