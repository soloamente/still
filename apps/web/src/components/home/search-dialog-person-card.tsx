"use client";

import IconStarFilled from "@still/ui/icons/star-filled";
import { cn } from "@still/ui/lib/utils";
import { type CSSProperties, type ReactNode, useState } from "react";

import {
	readableCoverSrc,
	sampleMostUsedDarkRgb,
} from "@/lib/search-dialog-people-portrait-scrim";
import {
	type PersonCard,
	personLine,
	personScrimStyle,
	personSpokenLabel,
	portraitSrcSet,
} from "@/lib/search-dialog-person";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";
import "@/components/home/search-dialog-person-card.css";

const POSTER_TILTS = ["-4deg", "2deg", "5deg"] as const;

export type PersonCardProps = {
	person: PersonCard;
	resultIndex: number;
	isFocused: boolean;
	onSelect: () => void;
};

/** Face, or the first letter when there is no picture or it fails to load. */
function Portrait({
	person,
	sizes,
	onColor,
	className,
}: {
	person: PersonCard;
	sizes: string;
	onColor: (rgb: string | null) => void;
	className?: string;
}) {
	const [isLoaded, setIsLoaded] = useState(false);
	const [hasFailed, setHasFailed] = useState(false);
	if (!person.profileUrl || hasFailed) {
		return (
			<span
				aria-hidden
				className={cn(
					"absolute inset-0 flex items-center justify-center pb-6 font-medium text-3xl text-muted-foreground",
					className,
				)}
			>
				{person.name.trim().charAt(0).toUpperCase() || "?"}
			</span>
		);
	}
	const src = tmdbCorsSrc(person.profileUrl);
	return (
		// biome-ignore lint/performance/noImgElement: TMDb already serves sized files
		<img
			src={src}
			srcSet={portraitSrcSet(src)}
			sizes={sizes}
			crossOrigin={
				tmdbCrossOrigin(person.profileUrl) ??
				(readableCoverSrc(person.profileUrl) ? "anonymous" : undefined)
			}
			alt=""
			draggable={false}
			decoding="async"
			data-loaded={isLoaded ? "" : undefined}
			onLoad={(event) => {
				// The picture is already here and readable, so the fade costs no extra request.
				onColor(sampleMostUsedDarkRgb(event.currentTarget));
				setIsLoaded(true);
			}}
			onError={() => setHasFailed(true)}
			className={cn(
				"person-card-portrait absolute inset-0 size-full object-cover object-[50%_18%]",
				className,
			)}
		/>
	);
}

function KnownPosters({
	urls,
	className,
}: {
	urls: readonly string[];
	className?: string;
}) {
	return (
		<span aria-hidden className={cn("flex", className)}>
			{urls.map((url, index) => (
				// biome-ignore lint/performance/noImgElement: TMDb already serves sized files
				<img
					key={url}
					src={tmdbCorsSrc(url)}
					crossOrigin={tmdbCrossOrigin(url)}
					alt=""
					draggable={false}
					decoding="async"
					style={
						{ "--i": index, "--tilt": POSTER_TILTS[index] } as CSSProperties
					}
					className="person-card-poster not-first:-ml-1.5 shrink-0 rounded-md bg-white/10 object-cover"
				/>
			))}
		</span>
	);
}

function PersonButton({
	person,
	resultIndex,
	isFocused,
	onSelect,
	size,
	deals = false,
	className,
	style,
	children,
}: PersonCardProps & {
	size: "tile" | "lead" | "top";
	/** Posters stay hidden until the card is pointed at. */
	deals?: boolean;
	className?: string;
	style?: CSSProperties;
	children: ReactNode;
}) {
	return (
		<button
			type="button"
			data-search-dialog-result-index={resultIndex}
			data-size={size}
			data-deals={deals ? "" : undefined}
			data-focused={isFocused ? "" : undefined}
			aria-label={personSpokenLabel(person)}
			onClick={onSelect}
			style={style}
			className={cn(
				"person-card relative isolate block w-full overflow-hidden rounded-2xl bg-card text-left text-white outline-none",
				isFocused && "search-dialog-keyboard-focus-wrap",
				className,
			)}
		>
			{children}
			{person.isFavorited ? (
				<span
					aria-hidden
					className="absolute top-2 right-2 flex size-5 items-center justify-center rounded-full bg-background/90 text-foreground"
				>
					<IconStarFilled size="12px" />
				</span>
			) : null}
		</button>
	);
}

/** One portrait in the wall. `isLead` is the large first card. */
export function PersonTile({
	isLead = false,
	...props
}: PersonCardProps & { isLead?: boolean }) {
	const { person } = props;
	const [color, setColor] = useState<string | null>(null);
	const posters = person.knownForPosterUrls ?? [];
	const line = isLead
		? personLine(person)
		: (person.knownForTitles[0] ?? personLine(person));
	const hasPhoto = Boolean(person.profileUrl);
	return (
		<PersonButton
			{...props}
			size={isLead ? "lead" : "tile"}
			deals={!isLead && posters.length > 0}
			className={cn("h-full", !isLead && "@2xl:aspect-5/6 aspect-3/4")}
		>
			<Portrait
				person={person}
				sizes={
					isLead
						? "(min-width: 48rem) 300px, 66vw"
						: "(min-width: 48rem) 144px, 32vw"
				}
				onColor={setColor}
			/>
			<span
				aria-hidden
				className="absolute -inset-px"
				style={personScrimStyle(hasPhoto ? color : null)}
			/>
			<span aria-hidden className="person-card-shade absolute inset-0" />
			<span
				className={cn(
					"person-card-caption absolute inset-x-0 bottom-0 flex flex-col",
					isLead ? "gap-1 p-4" : "p-2.5",
				)}
			>
				<span
					className={cn(
						"line-clamp-2 text-balance font-semibold",
						isLead ? "text-2xl leading-tight" : "text-[0.8125rem] leading-4",
					)}
				>
					{person.name}
				</span>
				{isLead ? (
					<>
						{line ? (
							<span className="truncate text-sm text-white/70">{line}</span>
						) : null}
						{posters.length > 0 ? (
							<KnownPosters urls={posters} className="mt-2" />
						) : null}
					</>
				) : posters.length > 0 ? (
					<span className="person-card-slot">
						<span className="person-card-line absolute inset-x-0 top-0 truncate text-white/70 text-xs leading-4">
							{line}
						</span>
						<KnownPosters
							urls={posters}
							className="absolute top-1.5 left-0.5"
						/>
					</span>
				) : line ? (
					<span className="truncate text-white/70 text-xs leading-4">
						{line}
					</span>
				) : null}
			</span>
		</PersonButton>
	);
}

/** The best match for a typed name: portrait, who they are, and their work. */
export function TopPersonCard(props: PersonCardProps) {
	const { person } = props;
	const [color, setColor] = useState<string | null>(null);
	const posters = person.knownForPosterUrls ?? [];
	return (
		<PersonButton
			{...props}
			size="top"
			className="@2xl:h-46 h-44"
			style={{
				backgroundColor: color
					? `color-mix(in oklab, ${color} 45%, black)`
					: "rgb(20, 20, 21)",
			}}
		>
			<span className="absolute inset-y-0 left-0 @2xl:w-44 w-34 overflow-hidden [mask-image:linear-gradient(to_right,black_62%,transparent)]">
				<Portrait person={person} sizes="176px" onColor={setColor} />
			</span>
			<span className="absolute inset-y-0 @2xl:right-6 right-4 @2xl:left-48 left-36 flex @2xl:flex-row flex-col @2xl:items-center justify-center @2xl:justify-between @2xl:gap-6 gap-3">
				<span className="flex min-w-0 flex-col gap-1">
					<span className="line-clamp-2 text-balance font-semibold @2xl:text-2xl text-xl leading-tight">
						{person.name}
					</span>
					<span className="truncate text-sm text-white/70">
						{personLine(person)}
					</span>
				</span>
				{posters.length > 0 ? (
					<KnownPosters urls={posters} className="shrink-0" />
				) : null}
			</span>
		</PersonButton>
	);
}

/** Someone without a photo: a poster of their work stands in for the face. */
export function PersonRow({
	person,
	resultIndex,
	isFocused,
	onSelect,
}: PersonCardProps) {
	const [posterUrl] = person.knownForPosterUrls ?? [];
	const line = person.knownForTitles[0] ?? personLine(person);
	return (
		<button
			type="button"
			data-search-dialog-result-index={resultIndex}
			aria-label={personSpokenLabel(person)}
			onClick={onSelect}
			className={cn(
				"flex w-full items-center gap-3 rounded-2xl bg-card p-2 text-left outline-none transition-[scale] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none",
				isFocused && "search-dialog-keyboard-focus-wrap",
			)}
		>
			<span
				aria-hidden
				className="relative flex h-13 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-foreground/8 font-medium text-muted-foreground text-sm"
			>
				{person.name.trim().charAt(0).toUpperCase() || "?"}
				{posterUrl ? (
					// biome-ignore lint/performance/noImgElement: TMDb already serves sized files
					<img
						src={tmdbCorsSrc(posterUrl)}
						crossOrigin={tmdbCrossOrigin(posterUrl)}
						alt=""
						loading="lazy"
						decoding="async"
						className="absolute inset-0 size-full object-cover"
					/>
				) : null}
			</span>
			<span className="flex min-w-0 flex-col">
				<span className="truncate font-semibold text-foreground text-sm leading-snug">
					{person.name}
				</span>
				{line ? (
					<span className="truncate text-muted-foreground text-xs leading-snug">
						{line}
					</span>
				) : null}
			</span>
		</button>
	);
}
