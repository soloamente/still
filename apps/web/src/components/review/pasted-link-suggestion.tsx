"use client";

import { Popover, PopoverAnchoredContent } from "@still/ui/components/popover";
import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import type { RefObject } from "react";

import { COMPOSER_POPUP_SURFACE_CLASS } from "@/lib/composer-popup-surface";
import {
	type PastedLinkMatch,
	pastedLinkMatchSubtitle,
} from "@/lib/pasted-link-match";
import type { TextareaCaretViewportAnchor } from "@/lib/textarea-caret-viewport";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

/** Offers the title behind a pasted link, beside the link. Tab or a tap takes it. */
export function PastedLinkSuggestion({
	match,
	anchor,
	container,
	popupRef,
	onAccept,
}: {
	match: PastedLinkMatch | null;
	anchor: TextareaCaretViewportAnchor | null;
	container: HTMLElement | null;
	popupRef: RefObject<HTMLDivElement | null>;
	onAccept: () => void;
}) {
	return (
		<Popover open={match != null} modal={false}>
			<PopoverAnchoredContent
				ref={popupRef}
				anchor={match ? anchor : null}
				side="bottom"
				align="start"
				portalContainer={container}
				positionerClassName="z-[100]"
				className={cn(
					COMPOSER_POPUP_SURFACE_CLASS,
					"w-max max-w-[min(100vw-2rem,20rem)] rounded-[1.75rem] p-2",
				)}
				role="group"
				aria-label="Pasted link"
			>
				{match ? (
					<button
						type="button"
						tabIndex={-1}
						className="flex w-full items-center gap-3 rounded-2xl py-1 pr-3 pl-1 text-left text-sm transition-colors active:bg-foreground/10 motion-reduce:transition-none [@media(hover:hover)]:hover:bg-foreground/10"
						// Keeps the caret, and the phone's keyboard, where they are.
						onMouseDown={(event) => event.preventDefault()}
						onClick={onAccept}
					>
						<span
							className={cn(
								"relative w-10 shrink-0 overflow-hidden bg-muted/40",
								match.kind === "person"
									? "aspect-square rounded-full"
									: "aspect-2/3 rounded-lg",
							)}
						>
							{match.imageUrl ? (
								<Image
									src={tmdbCorsSrc(match.imageUrl)}
									crossOrigin={tmdbCrossOrigin(match.imageUrl)}
									alt=""
									fill
									sizes="40px"
									className="object-cover"
									unoptimized
								/>
							) : null}
						</span>
						<span className="min-w-0 flex-1">
							<span className="block truncate font-medium">{match.label}</span>
							<span className="block truncate text-muted-foreground text-xs">
								{pastedLinkMatchSubtitle(match)}
							</span>
						</span>
						<span className="shrink-0 pl-2 font-medium text-muted-foreground text-xs">
							<span className="[@media(pointer:coarse)]:hidden" aria-hidden>
								Tab
							</span>
							<span className="hidden [@media(pointer:coarse)]:inline">
								Use title
							</span>
						</span>
					</button>
				) : null}
			</PopoverAnchoredContent>
		</Popover>
	);
}
