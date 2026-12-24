import { cn } from "@still/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";

import { HoverHint } from "@/components/ui/hover-hint";
import type { SuggestionReasonTitle } from "@/lib/suggestion-reason";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

/** Stays readable over any picture without a panel behind it. */
const EYEBROW_CLASSNAME =
	"font-semibold text-pure-white text-sm [text-shadow:0_0_0.75rem_rgb(0_0_0/0.7),0_0_0.25rem_rgb(0_0_0/0.45)]";

/** The one line above a card's title, such as "Watch tonight". */
export function SuggestionEyebrow({ children }: { children: string }) {
	return <p className={EYEBROW_CLASSNAME}>{children}</p>;
}

/** A cover that opens its title, and comes closer under a mouse. */
function ReasonCover({
	title: { title, href, coverUrl },
}: {
	title: SuggestionReasonTitle;
}) {
	return (
		<HoverHint label={title}>
			<Link
				href={href as Route}
				aria-label={title}
				draggable={false}
				className="group/cover pointer-events-auto relative block w-[clamp(2.25rem,2.2cqw,3rem)] rounded-[0.25rem] outline-none focus-visible:ring-2 focus-visible:ring-pure-white [@media(hover:hover)]:hover:z-10"
			>
				{/* biome-ignore lint/performance/noImgElement: TMDb and IGDB already serve sized art. */}
				<img
					src={tmdbCorsSrc(coverUrl)}
					crossOrigin={tmdbCrossOrigin(coverUrl)}
					alt=""
					draggable={false}
					className="aspect-2/3 w-full origin-bottom rounded-[0.25rem] object-cover transition-transform duration-200 ease-out motion-reduce:transition-none [@media(hover:hover)]:group-hover/cover:scale-[1.75]"
				/>
			</Link>
		</HoverHint>
	);
}

/**
 * What goes above a card's title, plus why it was suggested. On wide cards the
 * covers sit in the bottom corner, clear of the title and the picture. Narrow
 * cards have no free corner, so the closest title is named in the line instead.
 */
export function SuggestionReasonEyebrow({
	lead,
	titles,
}: {
	/** Such as "Today's pick". */
	lead: string | null;
	titles: readonly SuggestionReasonTitle[];
}) {
	const [closest] = titles;
	if (!closest) {
		return lead ? <SuggestionEyebrow>{lead}</SuggestionEyebrow> : null;
	}
	return (
		<>
			{lead ? (
				<div className="suggestion-reason-wide">
					<SuggestionEyebrow>{lead}</SuggestionEyebrow>
				</div>
			) : null}
			<p
				className={cn(
					EYEBROW_CLASSNAME,
					"suggestion-reason-narrow line-clamp-1 max-w-full",
				)}
			>
				Similar to {closest.title}
			</p>
			<div className="suggestion-reason-wide absolute bottom-[calc(var(--card-w)*0.032)] left-[calc(var(--card-w)*0.032)] text-left">
				<p className="mb-2.5 font-medium text-pure-white/80 text-sm">
					Similar to
				</p>
				<div className="flex gap-2">
					{titles.map((title) => (
						<ReasonCover key={title.id} title={title} />
					))}
				</div>
			</div>
		</>
	);
}
