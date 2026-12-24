"use client";

import { EyeGlyph18 } from "@still/ui/icons/nucleo-ui/EyeGlyph18";
import { EyeSlashGlyph18 } from "@still/ui/icons/nucleo-ui/EyeSlashGlyph18";
import { cn } from "@still/ui/lib/utils";
import { createContext, type ReactNode, useContext, useState } from "react";
import "./nsfw-art.css";

/** On without a provider, so guests and failed profile loads get the blur. */
const NsfwBlurContext = createContext(true);

/** Off without a provider: guests never see adult titles. */
const ShowsAdultContentContext = createContext(false);

/** Whether to offer ways to find adult titles. The server decides what it returns. */
export function useShowsAdultContent(): boolean {
	return useContext(ShowsAdultContentContext);
}

/** The two "18+ titles" settings, for everything below it. */
export function NsfwSettingsProvider({
	isBlurOn,
	showsAdultContent = false,
	children,
}: {
	isBlurOn: boolean;
	showsAdultContent?: boolean;
	children: ReactNode;
}) {
	return (
		<NsfwBlurContext.Provider value={isBlurOn}>
			<ShowsAdultContentContext.Provider value={showsAdultContent}>
				{children}
			</ShowsAdultContentContext.Provider>
		</NsfwBlurContext.Provider>
	);
}

/** The picture to use away from its tile (a toast, a flying cover): none while blurred. */
export function useNsfwSafeArtUrl(
	url: string | null,
	isNsfw: boolean,
): string | null {
	const isBlurOn = useContext(NsfwBlurContext);
	return isNsfw && isBlurOn ? null : url;
}

/**
 * Blurs the artwork inside one tile, with an eye button to show it. The button
 * is a sibling of the tile's own link, so pressing the tile still opens the
 * title. Put it around the link, inside whatever lifts on hover.
 */
export function NsfwArt({
	isNsfw,
	title,
	showTitle = false,
	isWide = false,
	className,
	children,
}: {
	isNsfw: boolean;
	title: string;
	/** Prints the title over the blur, for tiles whose poster is their only label. */
	showTitle?: boolean;
	/** Short, wide tiles: a smaller eye on the right, clear of a two-line title. */
	isWide?: boolean;
	className?: string;
	children: ReactNode;
}) {
	const isBlurOn = useContext(NsfwBlurContext);
	const [isShown, setIsShown] = useState(false);
	if (!isNsfw || !isBlurOn) return children;

	const Icon = isShown ? EyeSlashGlyph18 : EyeGlyph18;
	return (
		<div
			className={cn("nsfw-art relative", className)}
			data-hidden={isShown ? undefined : ""}
		>
			{children}
			{showTitle && !isShown ? (
				<span
					aria-hidden
					className="pointer-events-none absolute inset-0 z-10 grid place-items-center px-3 text-center font-semibold text-sm text-white leading-snug"
				>
					<span className="line-clamp-4 text-balance">{title}</span>
				</span>
			) : null}
			<button
				type="button"
				aria-label={`${isShown ? "Blur" : "Show"} poster for ${title}`}
				// The search dialog opens its highlighted result on Enter.
				onKeyDown={(event) => {
					if (event.key === "Enter" || event.key === " ") {
						event.stopPropagation();
					}
				}}
				onClick={() => setIsShown((shown) => !shown)}
				className={cn(
					"absolute z-20 grid cursor-pointer place-items-center rounded-full bg-background/80 text-foreground outline-none transition-colors duration-150 before:absolute before:-inset-1.5 before:content-[''] focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none [@media(hover:hover)]:hover:bg-background",
					isWide ? "top-1 right-1 size-7" : "top-2 left-2 size-8",
				)}
			>
				<Icon aria-hidden className="size-4" />
			</button>
		</div>
	);
}
