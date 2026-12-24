import { ChevronRightGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronRightGlyph18";
import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import type { WatchAnswer } from "@/lib/listing-answers";
import { buildMovieDetailViewHref } from "@/lib/movie-detail-view";

const FOCUS_CLASS =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card";

/** What people open a film page to find out, before anything else. */
export function ListingDetailAnswers({
	basePath,
	watch,
	notes,
}: {
	basePath: string;
	watch: WatchAnswer | null;
	/** Short lines: finish time, credits scene, next episode. */
	notes: readonly { key: string; content: ReactNode }[];
}) {
	return (
		<div className="flex w-full flex-col items-center gap-3 text-sm">
			{watch ? (
				<Link
					href={buildMovieDetailViewHref(basePath, "streaming")}
					className={cn(
						"inline-flex min-h-11 max-w-full items-center gap-2.5 rounded-full bg-background py-2 pr-4 font-medium text-foreground",
						watch.logos.length > 0 ? "pl-2" : "pl-4",
						DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
						FOCUS_CLASS,
					)}
				>
					{watch.logos.length > 0 ? (
						<span className="flex shrink-0 -space-x-2">
							{watch.logos.map((logo) => (
								<Image
									key={logo.id}
									src={`https://image.tmdb.org/t/p/w92${logo.path}`}
									alt=""
									width={28}
									height={28}
									unoptimized
									className="size-7 rounded-full object-cover"
								/>
							))}
						</span>
					) : null}
					<span className="min-w-0 text-pretty text-left leading-snug">
						{watch.label}
						{watch.country ? (
							<span className="font-normal text-muted-foreground">
								{" "}
								in {watch.country}
							</span>
						) : null}
					</span>
					<ChevronRightGlyph18 className="size-3.5 shrink-0" aria-hidden />
				</Link>
			) : null}
			{notes.length > 0 ? (
				<ul className="flex flex-col items-center gap-1 text-foreground/70">
					{notes.map((note) => (
						<li key={note.key} className="text-pretty">
							{note.content}
						</li>
					))}
				</ul>
			) : null}
		</div>
	);
}
